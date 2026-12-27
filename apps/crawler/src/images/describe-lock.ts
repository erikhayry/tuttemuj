/**
 * One `/images-describe` run per machine at a time (#132), so the site only ever sees one image
 * fetcher. `images:describe-next` takes the lock, `images:describe-save` gives it back. The owner is
 * the clone's `.cache` folder, so next and save (two processes) agree, and the nightly job can check
 * it with `images:describe-lock`. A lock older than STALE_MS is taken over: a run that died without
 * saving must not block the queue for ever.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { ImageDescribeLock } from "@tuttemuj/schema";
import { Schema } from "effect";
import type { Config } from "../config.ts";

/** Longer than a nightly session's time limit (90 min), so a live run is never taken over. */
export const STALE_MS = 3 * 60 * 60 * 1000;
/** Exit code when another run holds the lock (EX_TEMPFAIL: try again later). */
export const LOCK_HELD_EXIT = 75;

export type LockState =
  | { readonly state: "free" }
  | { readonly state: "mine"; readonly lock: ImageDescribeLock }
  | { readonly state: "held"; readonly lock: ImageDescribeLock }
  | { readonly state: "stale"; readonly lock: ImageDescribeLock };

const ownerOf = (config: Config) => resolve(config.CACHE_DIR);

export const readLock = async (config: Config, now = Date.now()): Promise<LockState> => {
  let raw: string;
  try {
    raw = await readFile(config.IMAGES_DESCRIBE_LOCK, "utf8");
  } catch {
    return { state: "free" };
  }
  // A broken file counts as free: it cannot name a live owner. `decodeUnknownOption` is like Zod's
  // `safeParse`, but returns an Effect `Option`: `Some(value)` when valid, `None` when not.
  const decoded = Schema.decodeUnknownOption(ImageDescribeLock)(safeJson(raw));
  if (decoded._tag === "None") return { state: "free" };
  const lock = decoded.value;
  if (lock.owner === ownerOf(config)) return { state: "mine", lock };
  if (now - Date.parse(lock.since) > STALE_MS) return { state: "stale", lock };
  return { state: "held", lock };
};

const safeJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

/** Takes the lock, or returns the lock someone else holds. */
export const acquireLock = async (config: Config): Promise<ImageDescribeLock | undefined> => {
  const current = await readLock(config);
  if (current.state === "held") return current.lock;
  if (current.state === "stale") {
    console.error(
      `taking over a stale lock from ${current.lock.owner} (since ${current.lock.since})`,
    );
  }
  const lock: ImageDescribeLock = { owner: ownerOf(config), since: new Date().toISOString() };
  await mkdir(dirname(config.IMAGES_DESCRIBE_LOCK), { recursive: true });
  await writeFile(config.IMAGES_DESCRIBE_LOCK, `${JSON.stringify(lock)}\n`);
  return undefined;
};

/** Gives the lock back if this clone holds it; never removes another run's lock. */
export const releaseLock = async (config: Config): Promise<void> => {
  if ((await readLock(config)).state === "mine")
    await rm(config.IMAGES_DESCRIBE_LOCK, { force: true });
};
