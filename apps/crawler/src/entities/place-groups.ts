import type { GazetteerEntry, PlaceMerge } from "@tuttemuj/schema";
import { normalizeName } from "../gazetteer/build.ts";

const namesOf = (e: GazetteerEntry): string[] =>
  [e.name, ...(e.alternateNames ?? [])].map(normalizeName);

/**
 * Group gazetteer entries into places, on evidence only: an entry that lists another entry's name
 * as an alternate, or a hand-confirmed entry in `merges` (data/sources/place-merges.json).
 * `own` maps a normalised gazetteer name to its entry index and `find` gives that entry's group
 * root (union-find), so the entities build and `images:describe-next` group places the same way.
 * Throws on a merge name that is not in the gazetteer.
 */
export function placeGroups(
  entries: readonly GazetteerEntry[],
  merges: readonly PlaceMerge[] = [],
): { own: Map<string, number>; find: (i: number) => number } {
  const parent = entries.map((_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] as number;
    parent[i] = r;
    return r;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };

  const own = new Map<string, number>();
  entries.forEach((e, i) => {
    own.set(normalizeName(e.name), i);
  });
  entries.forEach((e, i) => {
    for (const n of namesOf(e)) {
      const j = own.get(n);
      if (j !== undefined) union(i, j);
    }
  });
  for (const merge of merges) {
    const idx = merge.names.map((n) => {
      const j = own.get(normalizeName(n));
      if (j === undefined) throw new Error(`place-merges: "${n}" is not a gazetteer name`);
      return j;
    });
    for (const j of idx.slice(1)) union(idx[0] as number, j);
  }
  return { own, find };
}
