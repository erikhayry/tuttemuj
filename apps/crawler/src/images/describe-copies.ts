/**
 * Copies for `images:describe-next` (#213, #343). A byte-identical file (same SHA-1) is linked to the
 * row already described, without asking Claude again. A file with the same name, the same stem give
 * or take one suffix letter (#309), (#273) a near-identical picture (dHash), or (#319) a stem one
 * letter apart with a loosely similar picture, is only pointed out (`maybeCopyOf`), for Claude to
 * compare by eye. Images handed out earlier in the same run count too (`add`). A name shared across
 * folders or a bare-number name needs a close dHash as well (#406, `nameMatchOk`).
 */
import { basename } from "node:path";
import type { ImageScene } from "@tuttemuj/schema";
import { findCopy, nameKey, nameMatchOk, nearCopy } from "./find-copy.ts";

export type Fingerprint = { bytes: number; sha1: string; dhash?: string };

const fileName = (url: string) => basename(new URL(url).pathname).toLowerCase();

/** Adds `url` under `key`, after the rows already there (the oldest is tried first). */
const push = (map: Map<string, string[]>, key: string, url: string) => {
  const list = map.get(key);
  if (!list) map.set(key, [url]);
  else if (!list.includes(url)) list.push(url);
};

/** An index of the described rows, grown as the run hands out images. */
export function copyIndex(scenes: readonly ImageScene[]) {
  const bySha1 = new Map(
    scenes.flatMap((s) => (s.fingerprint ? [[s.fingerprint.sha1, s.url]] : [])),
  );
  const hashOf = new Map(
    scenes.flatMap((s) => (s.fingerprint?.dhash ? [[s.url, s.fingerprint.dhash]] : [])),
  );
  const byName = new Map<string, string[]>();
  // Same stem give or take one suffix letter (#309, `nameKey`): catches old rows that have no dHash.
  const byStem = new Map<string, string[]>();
  const remember = (url: string) => {
    push(byName, fileName(url), url);
    const key = nameKey(url);
    if (key) push(byStem, key, url);
  };
  for (const s of scenes) remember(s.url);
  // The first row under the same name (or stem) that `nameMatchOk` accepts (#406): a name shared
  // across folders or a bare number needs a close dHash too.
  const nameCopy = (
    map: Map<string, string[]>,
    key: string | undefined,
    url: string,
    dhash?: string,
  ) =>
    (key ? map.get(key) : undefined)?.find(
      (other) => other !== url && nameMatchOk(url, dhash, other, hashOf.get(other)),
    );
  const byHash = scenes.flatMap((s): [string, string][] =>
    s.fingerprint?.dhash ? [[s.fingerprint.dhash, s.url]] : [],
  );
  return {
    /** The described row with the same bytes, if any. */
    exact: (fp: Fingerprint) => bySha1.get(fp.sha1),
    /** A row that may be the same picture, for Claude to compare by eye; then remembers this image. */
    maybeAndAdd: (url: string, fp: Fingerprint): string | undefined => {
      bySha1.set(fp.sha1, url);
      const maybeCopyOf =
        nameCopy(byName, fileName(url), url, fp.dhash) ??
        nameCopy(byStem, nameKey(url), url, fp.dhash) ??
        findCopy(byHash, fp.dhash, url) ??
        nearCopy(byHash, fp.dhash, url);
      if (fp.dhash) {
        byHash.push([fp.dhash, url]);
        hashOf.set(url, fp.dhash);
      }
      remember(url);
      return maybeCopyOf;
    },
  };
}
