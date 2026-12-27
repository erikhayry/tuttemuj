import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type GazetteerEntry, PlaceExclusion, PlaceMerge } from "@tuttemuj/schema";
import { Schema } from "effect";
import { normalizeName } from "../gazetteer/build.ts";
import { exclusionCheck } from "./exclusions.ts";
import { placeGroups } from "./place-groups.ts";

/** Where one page's link to one gazetteer place goes: that name, another place's name, or nowhere. */
export type PlaceTarget = (pageUrl: string, gazetteerName: string) => string | undefined;

/**
 * Apply data/sources/place-exclusions.json to one page's link to a gazetteer name (#321), with the
 * same grouping (`placeGroups`) and lookup (`exclusionCheck`) as the entities build. Returns the
 * name unchanged when nothing applies, `undefined` when the link is removed, or the gazetteer name
 * of the place it is moved to. A name that is not in the gazetteer comes back unchanged.
 */
export function placeTarget(
  entries: readonly GazetteerEntry[],
  merges: readonly PlaceMerge[],
  exclusions: readonly PlaceExclusion[],
): PlaceTarget {
  const { own, find } = placeGroups(entries, merges);
  const check = exclusionCheck(exclusions, own, find);
  return (pageUrl, name) => {
    const i = own.get(normalizeName(name));
    if (i === undefined) return name;
    const root = find(i);
    const to = check(pageUrl, root);
    if (to === undefined) return undefined;
    return to === root ? name : entries[to]?.name;
  };
}

const readSource = async <A>(dataDir: string, file: string, schema: Schema.Codec<A>) =>
  Schema.decodeUnknownSync(schema)(
    JSON.parse(await readFile(join(dataDir, "sources", file), "utf8")),
  );

/** `placeTarget` with place-merges.json and place-exclusions.json read from `dataDir`. */
export async function readPlaceTarget(
  dataDir: string,
  entries: readonly GazetteerEntry[],
): Promise<PlaceTarget> {
  return placeTarget(
    entries,
    await readSource(dataDir, "place-merges.json", Schema.Array(PlaceMerge)),
    await readSource(dataDir, "place-exclusions.json", Schema.Array(PlaceExclusion)),
  );
}
