import { basename } from "node:path";
import { hashDistance } from "./dhash.ts";

/**
 * A file-name key for "maybe the same picture" (#309): the lower-case stem, without the extension
 * and without one last F, V or C (the site's variants of one picture, e.g. `LRAV025F.JPG` and
 * `VANDRING/Lrav025v.JPG`, or a colour copy `BRUMMELBc.jpg`). Other letters (`…_6a`, `…_6b`) are
 * usually a series of different pictures, so they are kept. Rows described before dHash (#273) can
 * only be matched this way. Short stems (under 4 characters after the cut) get no key.
 */
export function nameKey(url: string): string | undefined {
  const stem = basename(new URL(url).pathname)
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "");
  const key = stem.replace(/[cfv]$/, "");
  return key.length >= 4 ? key : undefined;
}

/**
 * At most this many of 64 dHash bits may differ for a "maybe the same picture" hint (#273). A
 * re-encoded, resized copy differs by a few bits; different pictures usually by 15 or more.
 */
const MAX_DISTANCE = 8;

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
