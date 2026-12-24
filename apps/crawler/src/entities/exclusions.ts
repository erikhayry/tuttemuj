import type { PlaceExclusion } from "@tuttemuj/schema";
import { normalizeName } from "../gazetteer/build.ts";

/**
 * Turn data/sources/place-exclusions.json into a lookup: "where does this page's link to this
 * place go?". It returns the root itself when nothing applies, `undefined` when the link is
 * removed, or the root of the entry's `moveTo` place when the link is moved there.
 * `own` maps a gazetteer name to its entry index and `find` gives that entry's merged group,
 * so an exclusion by any name of a merged place covers the whole place.
 * Throws on a name that is not in the gazetteer, like place-merges does.
 */
export function exclusionCheck(
  exclusions: readonly PlaceExclusion[],
  own: ReadonlyMap<string, number>,
  find: (i: number) => number,
): (pageUrl: string, root: number) => number | undefined {
  const rootOf = (name: string) => {
    const i = own.get(normalizeName(name));
    if (i === undefined) throw new Error(`place-exclusions: "${name}" is not a gazetteer name`);
    return find(i);
  };
  // pageUrl -> (excluded root -> moveTo root, or undefined to drop)
  const excluded = new Map<string, Map<number, number | undefined>>();
  for (const x of exclusions) {
    const roots = excluded.get(x.pageUrl) ?? new Map<number, number | undefined>();
    roots.set(rootOf(x.placeName), x.moveTo === undefined ? undefined : rootOf(x.moveTo));
    excluded.set(x.pageUrl, roots);
  }
  return (pageUrl, root) => {
    const roots = excluded.get(pageUrl);
    return roots?.has(root) ? roots.get(root) : root;
  };
}
