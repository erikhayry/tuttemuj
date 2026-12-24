import type { PlaceExclusion } from "@tuttemuj/schema";
import { normalizeName } from "../gazetteer/build.ts";

/**
 * Turn data/sources/place-exclusions.json into a check: "may this page join this place?".
 * `own` maps a gazetteer name to its entry index and `find` gives that entry's merged group,
 * so an exclusion by any name of a merged place covers the whole place.
 * Throws on a name that is not in the gazetteer, like place-merges does.
 */
export function exclusionCheck(
  exclusions: readonly PlaceExclusion[],
  own: ReadonlyMap<string, number>,
  find: (i: number) => number,
): (pageUrl: string, root: number) => boolean {
  const excluded = new Map<string, Set<number>>();
  for (const x of exclusions) {
    const i = own.get(normalizeName(x.placeName));
    if (i === undefined)
      throw new Error(`place-exclusions: "${x.placeName}" is not a gazetteer name`);
    const roots = excluded.get(x.pageUrl) ?? new Set<number>();
    roots.add(find(i));
    excluded.set(x.pageUrl, roots);
  }
  return (pageUrl, root) => !excluded.get(pageUrl)?.has(root);
}
