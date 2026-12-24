/** Helpers shared by the game builders: stable ids, seeded picks and the place lookup. */
import { createHash } from "node:crypto";
import {
  type GeoPoint,
  normalizeName,
  type PageExtraction,
  type PlaceEntity,
} from "@tuttemuj/schema";

/** A stable short id from the parts that make an item unique. Same input, same id, every build. */
export const stableId = (...parts: readonly (string | number)[]): string =>
  createHash("sha256").update(parts.join("\n")).digest("hex").slice(0, 16);

/**
 * A deterministic shuffle: items are ordered by the hash of seed + item, so a build gives the same
 * wrong options every time, and different questions get different ones.
 */
export const seededOrder = <T>(seed: string, items: readonly T[], key: (t: T) => string): T[] =>
  items
    .map((item) => ({ item, h: stableId(seed, key(item)) }))
    .sort((a, b) => a.h.localeCompare(b.h))
    .map(({ item }) => item);

/**
 * The whole town is a place too, but its point is only the town centre: walking there says nothing
 * about "this place", so no game item is tied to it.
 */
const TOWN_ID = "nykarleby";

export type LocatedPlace = PlaceEntity & { readonly location: GeoPoint };

/**
 * Located place ids for a name as written on a page. A page names a place as its mention is called,
 * so every name of the mention is tried against the places that list that page (same rule as the
 * loader's `placeIdsFor` in apps/loader/src/rows.ts). Places without a location (and the
 * town itself) are left out.
 */
export const placeLookup = (places: readonly PlaceEntity[]) => {
  const located = new Map<string, LocatedPlace>();
  const index = new Map<string, Map<string, Set<string>>>();
  for (const place of places) {
    if (!place.location || place.id === TOWN_ID) continue;
    located.set(place.id, place as LocatedPlace);
    const names = [place.name, ...place.aliases].map(normalizeName);
    for (const url of place.pages) {
      const byName = index.get(url) ?? new Map<string, Set<string>>();
      index.set(url, byName);
      for (const name of names) byName.set(name, (byName.get(name) ?? new Set()).add(place.id));
    }
  }
  const idsFor = (page: PageExtraction, name: string): string[] => {
    const mention = page.places.find((p) => p.name === name);
    const byName = index.get(page.sourceUrl);
    const ids = new Set<string>();
    for (const key of [name, ...(mention?.alternateNames ?? [])].map(normalizeName))
      for (const id of byName?.get(key) ?? []) ids.add(id);
    return [...ids].sort();
  };
  return { located, idsFor };
};
export type PlaceLookup = ReturnType<typeof placeLookup>;
