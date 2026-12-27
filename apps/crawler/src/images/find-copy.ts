import { hashDistance } from "./dhash.ts";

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
