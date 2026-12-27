// The lock that keeps `images:describe-next` to one image fetcher on the machine at a time (#132):
// the nightly job, the owner by hand, or an agent. Only a clone path and a time, no page data.
import { Schema } from "effect";
import { IsoDateTime } from "./source.ts";

export const ImageDescribeLock = Schema.Struct({
  /** The `.cache` folder of the clone that holds the lock (so next and save agree on it). */
  owner: Schema.NonEmptyString,
  since: IsoDateTime,
});
export type ImageDescribeLock = typeof ImageDescribeLock.Type;
