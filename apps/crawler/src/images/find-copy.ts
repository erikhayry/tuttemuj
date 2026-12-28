import { basename, dirname } from "node:path";
import { hashDistance } from "./dhash.ts";

/**
 * A file-name key for "maybe the same picture" (#309, #319): the lower-case stem, without the
 * extension and without one last C, D, F, P or V (the site's variants of one picture, e.g.
 * `LRAV025F.JPG` and `VANDRING/Lrav025v.JPG`, a colour copy `BRUMMELBc.jpg`, a detail `fgar064d`, a
 * panorama `vyfrkt1p`). Other letters (`…_6a`, `…_6b`) are usually a series of different pictures,
 * so they are kept. Rows described before dHash (#273) can only be matched this way. Short stems
 * (under 4 characters after the cut) get no key.
 */
export function nameKey(url: string): string | undefined {
  const stem = basename(new URL(url).pathname)
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "");
  const key = stem.replace(/[cdfpv]$/, "");
  return key.length >= 4 ? key : undefined;
}

/**
 * Two keys of at least 6 characters that differ by one inserted letter (`joupers` / `jouper`,
 * `ltaax107` / `ltax107`), never a digit (`nnch065` / `nnch0651` are different cards). Alone this
 * matched mostly different pictures (#319: 133 pairs in the described set, 4 real copies), so it is
 * only used together with a loose dHash match (`nearCopy`).
 */
export function oneLetterApart(a: string, b: string): boolean {
  if (a.length < 6 || b.length < 6 || Math.abs(a.length - b.length) !== 1) return false;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  return !/\d/.test(long[i] ?? "") && short.slice(i) === long.slice(i + 1);
}

/**
 * At most this many of 64 dHash bits may differ for a "maybe the same picture" hint (#273). A
 * re-encoded, resized copy differs by a few bits; different pictures usually by 15 or more. Was 8
 * until #406: on the described rows, 6 to 8 bits gave 1 real copy and 5 different pictures.
 */
const MAX_DISTANCE = 5;
/** The looser bound used only with a one-letter name match (#319): 0 false hints in the described set. */
const NEAR_NAME_DISTANCE = 20;

/** The described image whose dHash is closest to `dhash`, when it is close enough; never `self`. */
export function findCopy(
  hashes: readonly (readonly [string, string])[],
  dhash: string | undefined,
  self: string,
): string | undefined {
  if (!dhash) return undefined;
  let best: { url: string; d: number } | undefined;
  for (const [h, url] of hashes) {
    if (url === self) continue;
    const d = hashDistance(dhash, h);
    if (d <= MAX_DISTANCE && (!best || d < best.d)) best = { url, d };
  }
  return best?.url;
}

/**
 * A described image whose name key is one letter apart from this one's and whose dHash is within
 * `NEAR_NAME_DISTANCE` bits (#319): two weak signals that together picked only real copies. `hashes`
 * pairs each dHash with its image URL, as for `findCopy`.
 */
export function nearCopy(
  hashes: readonly (readonly [string, string])[],
  dhash: string | undefined,
  self: string,
): string | undefined {
  const key = nameKey(self);
  if (!dhash || !key) return undefined;
  for (const [h, url] of hashes) {
    const other = nameKey(url);
    if (url === self || !other || !oneLetterApart(key, other)) continue;
    if (hashDistance(dhash, h) <= NEAR_NAME_DISTANCE) return url;
  }
  return undefined;
}

const folder = (url: string) => dirname(new URL(url).pathname).toLowerCase();
const stemOf = (url: string) =>
  basename(new URL(url).pathname)
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "");

/**
 * May a same-name or same-stem match be pointed out (#406)? Alone, a name shared across folders
 * (`turist59/kuddnas.jpg`, `carmen/kuddnas.jpg`) or a bare number (`andersson/09.jpg`,
 * `socklotsk/09.jpg`) mostly paired different pictures, so those need a dHash within
 * `NEAR_NAME_DISTANCE` bits too. A row described before dHash (#273) has none: then only a code-like
 * stem (letters and digits, like the site's `lrav025`) still counts across folders. Matches in one
 * folder are kept as before. `hash` and `otherHash` are the two images' dHashes, if any.
 */
export function nameMatchOk(
  url: string,
  hash: string | undefined,
  other: string,
  otherHash: string | undefined,
): boolean {
  const stem = stemOf(url);
  const bareNumber = /^\d+$/.test(stem);
  if (!bareNumber && folder(url) === folder(other)) return true;
  if (hash && otherHash) return hashDistance(hash, otherHash) <= NEAR_NAME_DISTANCE;
  return !bareNumber && /\d/.test(stem) && /[a-z]/.test(stem);
}
