/**
 * The machine-wide `/images-describe` lock (#132, see images/describe-lock.ts).
 *
 *   status   prints who holds it; exits 0 when free, stale or held by this clone, 75 when another
 *            run holds it. The nightly job calls this before each run.
 *   release  removes it if this clone holds it (after a run that stopped before saving).
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:describe-lock [status|release]
 */
import { loadConfig } from "../config.ts";
import { LOCK_HELD_EXIT, readLock, releaseLock } from "../images/describe-lock.ts";

const config = loadConfig();
const command = process.argv[2] ?? "status";

if (command === "release") {
  await releaseLock(config);
  console.log("released (if this clone held it)");
} else if (command === "status") {
  const current = await readLock(config);
  console.log(
    current.state === "free"
      ? "free"
      : `${current.state}: ${current.lock.owner} since ${current.lock.since}`,
  );
  if (current.state === "held") process.exit(LOCK_HELD_EXIT);
} else {
  console.error(`unknown command "${command}" (status or release)`);
  process.exit(2);
}
