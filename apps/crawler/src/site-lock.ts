/**
 * One process fetching from nykarlebyvyer.nu per machine (#132, #285). The crawl, `images:classify`
 * and `images:describe-next` all take this lock before their first request, so the site only ever
 * sees one fetcher, whichever clone, worktree or agent runs it.
 *
 * - crawl and classify hold it for their own process (`withSiteLock`) and give it back when done.
 * - describe holds it across two processes: `images:describe-next` takes it, `images:describe-save`
 *   gives it back. The owner is the clone's `.cache` folder, so both agree it is theirs.
 *
 * A lock older than STALE_MS, or whose process has died, is taken over: a run that died without
 * giving it back must not block fetching for ever.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { type SiteFetchJob, SiteFetchLock } from "@tuttemuj/schema";
import { Schema } from "effect";
import type { Config } from "./config.ts";

/** Longer than a nightly crawl or describe session (90 min), so a live run is never taken over. */
export const STALE_MS = 3 * 60 * 60 * 1000;
/** Exit code when another fetcher holds the lock (EX_TEMPFAIL: try again later). */
export const LOCK_HELD_EXIT = 75;
const POLL_MS = 30_000;

export type LockState =
  | { readonly state: "free" }
  | { readonly state: "mine"; readonly lock: SiteFetchLock }
  | { readonly state: "held"; readonly lock: SiteFetchLock }
  | { readonly state: "stale"; readonly lock: SiteFetchLock };

const ownerOf = (config: Config) => resolve(config.CACHE_DIR);

const alive = (pid: number) => {
  try {
    process.kill(pid, 0); // signal 0 only checks that the process exists
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM"; // exists, but another user's
  }
};

/** Who holds the lock, as seen by `job` in this clone. */
export const readLock = async (
  config: Config,
  job: SiteFetchJob,
  now = Date.now(),
): Promise<LockState> => {
  let raw: string;
  try {
    raw = await readFile(config.SITE_FETCH_LOCK, "utf8");
  } catch {
    return { state: "free" };
  }
  // A broken file counts as free: it cannot name a live owner. `decodeUnknownOption` is like Zod's
  // `safeParse`, but returns an Effect `Option`: `Some(value)` when valid, `None` when not.
  const decoded = Schema.decodeUnknownOption(SiteFetchLock)(safeJson(raw));
  if (decoded._tag === "None") return { state: "free" };
  const lock = decoded.value;
  // Same clone and job (and process, if it has one): describe's save step, a rerun of next after
  // a stop, or crawl/classify giving their own lock back.
  const sameProcess = lock.pid === undefined || lock.pid === process.pid;
  if (lock.owner === ownerOf(config) && lock.job === job && sameProcess)
    return { state: "mine", lock };
  if (now - Date.parse(lock.since) > STALE_MS) return { state: "stale", lock };
  if (lock.pid !== undefined && !alive(lock.pid)) return { state: "stale", lock };
  return { state: "held", lock };
};

const safeJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

/**
 * Takes the lock for `job`, or returns the lock another fetcher holds. With `pid`, the lock is tied
 * to this process (crawl, classify). Creating the file uses the `wx` flag (fail if it exists), so two
 * processes that both saw it free cannot both win.
 */
export const acquireLock = async (
  config: Config,
  job: SiteFetchJob,
  options: { readonly pid?: boolean } = {},
): Promise<SiteFetchLock | undefined> => {
  const current = await readLock(config, job);
  if (current.state === "held") return current.lock;
  if (current.state === "stale") {
    console.error(
      `taking over a stale site lock (${current.lock.job} in ${current.lock.owner}, since ${current.lock.since})`,
    );
  }
  const lock: SiteFetchLock = {
    owner: ownerOf(config),
    job,
    since: new Date().toISOString(),
    ...(options.pid ? { pid: process.pid } : {}),
  };
  await mkdir(dirname(config.SITE_FETCH_LOCK), { recursive: true });
  if (current.state !== "free") await rm(config.SITE_FETCH_LOCK, { force: true });
  try {
    await writeFile(config.SITE_FETCH_LOCK, `${JSON.stringify(lock)}\n`, { flag: "wx" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    const winner = await readLock(config, job);
    return winner.state === "free" ? acquireLock(config, job, options) : winner.lock;
  }
  return undefined;
};

/** Gives the lock back if this clone holds it for `job`; never removes another fetcher's lock. */
export const releaseLock = async (config: Config, job: SiteFetchJob): Promise<void> => {
  if ((await readLock(config, job)).state === "mine")
    await rm(config.SITE_FETCH_LOCK, { force: true });
};

export const heldMessage = (lock: SiteFetchLock) =>
  `Another site fetcher holds the lock (${lock.job} in ${lock.owner}, since ${lock.since}). Stop and try later.`;

/**
 * Runs `fetchAll` while holding the lock for this process, waiting up to SITE_LOCK_WAIT_S for
 * another fetcher to finish. Exits LOCK_HELD_EXIT without running it if the lock stays taken.
 * The lock is given back however `fetchAll` ends (`finally`), also on Ctrl-C.
 */
export const withSiteLock = async <A>(
  config: Config,
  job: SiteFetchJob,
  fetchAll: () => Promise<A>,
): Promise<A> => {
  const deadline = Date.now() + config.SITE_LOCK_WAIT_S * 1000;
  let heldBy = await acquireLock(config, job, { pid: true });
  if (heldBy && config.SITE_LOCK_WAIT_S > 0) console.error(`${heldMessage(heldBy)} Waiting…`);
  while (heldBy && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, Math.min(POLL_MS, deadline - Date.now())));
    heldBy = await acquireLock(config, job, { pid: true });
  }
  if (heldBy) {
    console.error(heldMessage(heldBy));
    process.exit(LOCK_HELD_EXIT);
  }
  const onSignal = () => {
    void releaseLock(config, job).finally(() => process.exit(130));
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  try {
    return await fetchAll();
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    await releaseLock(config, job);
  }
};
