// Images to describe again (#340), in data/sources/image-redescribe.json. Rows in
// data/derived/image-scenes.jsonl are never edited: `images:describe-next` hands a listed image out
// first, and the new row it saves wins over the old one (`latestScenes`).
import { Schema } from "effect";
import type { ImageScene } from "./image-scene.ts";
import { IsoDateTime, SourceUrl } from "./source.ts";

export const ImageRedescribe = Schema.Struct({
  url: SourceUrl,
  /**
   * Queued while the image's latest row was described before this time; a newer row clears it.
   * Must not be in the future (#346): a future `since` keeps the image queued even after its new row.
   */
  since: IsoDateTime,
  /** What was wrong with the old row, in our own words (never page text). */
  reason: Schema.NonEmptyString.check(Schema.isMaxLength(200)),
});

export const ImageRedescribeFile = Schema.Array(ImageRedescribe);
export type ImageRedescribeFile = typeof ImageRedescribeFile.Type;

/** URLs still waiting: listed, and with no row described at or after `since`. */
export const pendingRedescribes = (
  list: ImageRedescribeFile,
  scenes: readonly ImageScene[],
): Set<string> => {
  const latest = new Map<string, string>();
  for (const s of scenes)
    if ((latest.get(s.url) ?? "") < s.describedAt) latest.set(s.url, s.describedAt);
  // ISO times in UTC compare correctly as strings.
  return new Set(
    list
      .filter((r) => (latest.get(r.url) ?? "") < new Date(r.since).toISOString())
      .map((r) => r.url),
  );
};

/**
 * Rows whose `since` is later than `now` (#346). The schema can't check this itself (a decode should
 * not depend on the clock), so the loader calls it and refuses the file.
 */
export const futureRedescribes = (list: ImageRedescribeFile, now: Date): ImageRedescribeFile =>
  list.filter((r) => new Date(r.since).getTime() > now.getTime());
