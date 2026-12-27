/**
 * The machine-wide site-fetch lock (#132, #285, see site-lock.ts).
 *
 *   status [job]   prints who holds it; exits 0 when `job` could take it (free, stale or already
 *                  this clone's), 75 when another fetcher holds it. The nightly jobs call this before
 *                  each describe run.
 *   release [job]  removes it if this clone holds it for `job` (after a describe run that stopped
 *                  before saving).
 *
 * `job` is crawl, images:classify or images:describe (default).
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler site-lock [status|release] [job]
 */
import { SiteFetchJob } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { LOCK_HELD_EXIT, readLock, releaseLock } from "../site-lock.ts";

const config = loadConfig();
const command = process.argv[2] ?? "status";
const job = Schema.decodeUnknownSync(SiteFetchJob)(process.argv[3] ?? "images:describe");

if (command === "release") {
  await releaseLock(config, job);
  console.log("released (if this clone held it)");
} else if (command === "status") {
  const current = await readLock(config, job);
  console.log(
    current.state === "free"
      ? "free"
      : `${current.state}: ${current.lock.job} in ${current.lock.owner} since ${current.lock.since}`,
  );
  if (current.state === "held") process.exit(LOCK_HELD_EXIT);
} else {
  console.error(`unknown command "${command}" (status or release)`);
  process.exit(2);
}
