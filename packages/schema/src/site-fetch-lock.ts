// The machine-wide lock that keeps fetching from nykarlebyvyer.nu to one process at a time (#132,
// #285): the crawl, `images:classify` and `images:describe-next` all take it, whether run by the
// nightly jobs, the owner by hand or an agent. Only a clone path, a job name and a time; no page data.
import { Schema } from "effect";
import { IsoDateTime } from "./source.ts";

/** The commands that fetch from the site. */
export const SiteFetchJob = Schema.Literals(["crawl", "images:classify", "images:describe"]);
export type SiteFetchJob = typeof SiteFetchJob.Type;

export const SiteFetchLock = Schema.Struct({
  /** The `.cache` folder of the clone that holds the lock (so describe's next and save agree). */
  owner: Schema.NonEmptyString,
  job: SiteFetchJob,
  since: IsoDateTime,
  /**
   * The holder's process id, for jobs that hold the lock in one process (crawl, classify). A lock
   * whose process is gone is stale at once. Describe holds it across two processes, so has none.
   */
  pid: Schema.optionalKey(Schema.Int),
});
export type SiteFetchLock = typeof SiteFetchLock.Type;
