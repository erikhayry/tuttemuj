// Looks that tell two similar landmarks apart (#410). Kyrkan and klockstapeln both have a tower
// with a lanternin and a spire, so a look that only says "torn med lanternin och spira" fits
// either. Each pattern below is a feature our own saved evidence (image-scenes.jsonl) names for one
// of them and never for the other; `landmarkLooks` keeps at least one look that names it.

type Look = { look: string; imageUrl: string };

/**
 * Per landmark, its distinguishing features, most telling first. Word edges are `(?<!\p{L})` and
 * `(?!\p{L})`, as in landmark-look-words.ts, so "åttkantig" or "fristående" count as whole words.
 * - kyrkan: the clock face (urtavla), and the tower standing on the church body (kyrktak,
 *   kyrkobyggnad, "kyrka med … tak").
 * - klockstapeln: free-standing (fristående), or the smaller tower next to the church.
 */
const DISTINGUISHING: Readonly<Record<string, readonly RegExp[]>> = {
  kyrkan: [
    /(?<!\p{L})urtavla\p{L}*/iu,
    /(?<!\p{L})(?:kyrktak\p{L}*|kyrkobyggnad\p{L}*|kyrka\p{L}*\s+med\s+\p{L}+\s+tak)(?!\p{L})/iu,
  ],
  klockstapeln: [
    /(?<!\p{L})fristående(?!\p{L})/iu,
    /(?<!\p{L})(?:mindre|lägre)\s+(?:torn|spir)\p{L}*/iu,
  ],
};

/** The landmark's distinguishing features, or none when it has no look-alike. */
export const distinguishingFeatures = (name: string): readonly RegExp[] =>
  DISTINGUISHING[name.toLowerCase()] ?? [];

/**
 * `picked` (the best looks, at most `max`) with at least one look that names a distinguishing
 * feature of `name`, when any look in `ranked` (all looks, best first) does. If none of `picked`
 * names one, the best such look from `ranked` takes the last place. (`picked` is shorter
 * than `max` only when it holds all of `ranked`.) Pure and deterministic.
 */
export const withDistinguishingLook = (
  name: string,
  picked: readonly Look[],
  ranked: readonly Look[],
  max: number,
): Look[] => {
  const features = distinguishingFeatures(name);
  const names = (l: Look) => features.some((f) => f.test(l.look));
  if (features.length === 0 || picked.some(names)) return [...picked];
  // The most telling feature first: a clock face beats "kyrka med … tak".
  for (const feature of features) {
    const best = ranked.find((l) => feature.test(l.look));
    if (best) return [...picked.slice(0, max - 1), best];
  }
  return [...picked];
};

/** Which looks of `looks` name a distinguishing feature of `name` (for the build's log). */
export const distinguishingLooks = (name: string, looks: readonly Look[]): Look[] => {
  const features = distinguishingFeatures(name);
  return looks.filter((l) => features.some((f) => f.test(l.look)));
};
