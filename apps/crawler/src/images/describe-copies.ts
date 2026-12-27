/**
 * Copies for `images:describe-next` (#213, #343). A byte-identical file (same SHA-1) is linked to the
 * row already described, without asking Claude again. A file with the same name, the same stem give
 * or take one suffix letter (#309), (#273) a near-identical picture (dHash), or (#319) a stem one
 * letter apart with a loosely similar picture, is only pointed out (`maybeCopyOf`), for Claude to
 * compare by eye. Images handed out earlier in the same run count too (`add`).
 */
import { basename } from "node:path";
import type { ImageScene } from "@tuttemuj/schema";
import { findCopy, nameKey, nearCopy } from "./find-copy.ts";

export type Fingerprint = { bytes: number; sha1: string; dhash?: string };

const fileName = (url: string) => basename(new URL(url).pathname).toLowerCase();

/** An index of the described rows, grown as the run hands out images. */
export function copyIndex(scenes: readonly ImageScene[]) {
  const bySha1 = new Map(
    scenes.flatMap((s) => (s.fingerprint ? [[s.fingerprint.sha1, s.url]] : [])),
  );
  const byName = new Map(scenes.map((s) => [fileName(s.url), s.url]));
  // Same stem give or take one suffix letter (#309, `nameKey`): catches old rows that have no dHash.
  const byStem = new Map(
    scenes.flatMap((s): [string, string][] => {
      const key = nameKey(s.url);
      return key ? [[key, s.url]] : [];
    }),
  );
  const stemCopy = (url: string) => {
    const key = nameKey(url);
    const hit = key ? byStem.get(key) : undefined;
    return hit !== url ? hit : undefined;
  };
  const byHash = scenes.flatMap((s): [string, string][] =>
    s.fingerprint?.dhash ? [[s.fingerprint.dhash, s.url]] : [],
  );
  return {
    /** The described row with the same bytes, if any. */
    exact: (fp: Fingerprint) => bySha1.get(fp.sha1),
    /** A row that may be the same picture, for Claude to compare by eye; then remembers this image. */
    maybeAndAdd: (url: string, fp: Fingerprint): string | undefined => {
      bySha1.set(fp.sha1, url);
      const sameName = byName.get(fileName(url));
      const maybeCopyOf =
        (sameName !== url ? sameName : undefined) ??
        stemCopy(url) ??
        findCopy(byHash, fp.dhash, url) ??
        nearCopy(byHash, fp.dhash, url);
      if (fp.dhash) byHash.push([fp.dhash, url]);
      byName.set(fileName(url), byName.get(fileName(url)) ?? url);
      const key = nameKey(url);
      if (key && !byStem.has(key)) byStem.set(key, url);
      return maybeCopyOf;
    },
  };
}
