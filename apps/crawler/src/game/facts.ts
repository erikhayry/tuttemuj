// What the badges can draw from: the facts in data/ that are tied to a located place.
import { normalizeName, type PageExtraction, type PlaceEntity } from "@tuttemuj/schema";
import type { SensitiveFilter } from "./sensitive.ts";

/** A place id or other key → the pages that show it. */
export type Evidence = Map<string, Set<string>>;

export type Facts = {
  /** Located places, sorted by id. */
  places: readonly PlaceEntity[];
  /** use → place id → pages. */
  uses: Map<string, Evidence>;
  nameOrigins: Evidence;
  maps: Evidence;
  /** Image (page + number) at a located place → pages. */
  images: Evidence;
  /** Century (1600, 1700…) of an event at a located place → pages. */
  centuries: Map<number, Set<string>>;
  /** "month-day" of an event at a located place → pages. */
  days: Evidence;
  /** Every page about a located place. */
  pages: Set<string>;
};

const add = <K>(map: Map<K, Set<string>>, key: K, url: string) =>
  map.set(key, (map.get(key) ?? new Set()).add(url));

export function collectFacts(
  allPlaces: readonly PlaceEntity[],
  extracted: readonly PageExtraction[],
  sensitive: SensitiveFilter,
): Facts {
  const places = allPlaces.filter((p) => p.location).sort((a, b) => a.id.localeCompare(b.id));
  // page → any name of a place → place ids, the same matching the loader does.
  const index = new Map<string, Map<string, Set<string>>>();
  for (const place of places)
    for (const url of place.pages) {
      const byName = index.get(url) ?? new Map<string, Set<string>>();
      index.set(url, byName);
      for (const name of [place.name, ...place.aliases]) add(byName, normalizeName(name), place.id);
    }

  const facts: Facts = {
    places,
    uses: new Map(),
    nameOrigins: new Map(),
    maps: new Map(),
    images: new Map(),
    centuries: new Map(),
    days: new Map(),
    pages: new Set(),
  };

  for (const page of extracted) {
    const url = page.sourceUrl;
    const byName = index.get(url);
    if (!byName) continue;
    facts.pages.add(url);
    const idsFor = (name: string): Set<string> => {
      const mention = page.places.find((p) => p.name === name);
      const names = [name, ...(mention?.alternateNames ?? [])].map(normalizeName);
      return new Set(names.flatMap((n) => [...(byName.get(n) ?? [])]));
    };

    for (const mention of page.places) {
      const ids = idsFor(mention.name);
      for (const id of ids) {
        if (mention.nameOrigin && !sensitive.text(url, mention.nameOrigin))
          add(facts.nameOrigins, id, url);
        for (const { use } of mention.uses ?? []) {
          const key = use.trim().toLowerCase();
          const byPlace: Evidence = facts.uses.get(key) ?? new Map();
          facts.uses.set(key, byPlace);
          add(byPlace, id, url);
        }
      }
    }
    if (page.pageType === "map")
      for (const ids of byName.values()) for (const id of ids) add(facts.maps, id, url);
    for (const image of page.images ?? [])
      if (image.places.some((name) => idsFor(name).size > 0))
        add(facts.images, `${url}#${image.image}`, url);
    for (const event of page.events) {
      if (!event.places.some((name) => idsFor(name).size > 0)) continue;
      if (sensitive.event(url, event)) continue;
      const { year, month, day } = event.date ?? {};
      if (year !== undefined) add(facts.centuries, Math.floor(year / 100) * 100, url);
      if (month !== undefined && day !== undefined) add(facts.days, `${month}-${day}`, url);
    }
  }
  return facts;
}
