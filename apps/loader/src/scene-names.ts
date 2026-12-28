import type { FrontierEntry, PlaceEntity } from "@tuttemuj/schema";
import { normalizeName } from "@tuttemuj/schema";

/** What the image's own pages say: which places each page links to (`page_places`). */
export type ScenePageLinks = {
  frontier: readonly FrontierEntry[];
  pagePlaces: readonly { page_url: string; place_id: string }[];
};

/** One place among `places`: the only one, else the only located one (the button only uses located places). */
const single = (places: readonly PlaceEntity[]): string | undefined => {
  if (places.length === 1) return places[0]?.id;
  const located = places.filter((p) => p.location !== undefined);
  return located.length === 1 ? located[0]?.id : undefined;
};

/**
 * A scene names gazetteer places. Name, alias or gazetteer name → place id. When a name fits several
 * places (#396), deterministic tie-breaks on our own data decide, in this order:
 * 1. a single place (or single located place) among them all;
 * 2. the same among those the image's own pages link to;
 * 3. the same among those whose own name is the scene's name (a place called X beats one also known as X).
 * Otherwise the name is left out: we never guess which one.
 */
export const sceneNameIndex = (places: readonly PlaceEntity[], links?: ScenePageLinks) => {
  const byName = new Map<string, PlaceEntity[]>();
  for (const p of places)
    for (const name of new Set([p.name, ...p.aliases, ...p.gazetteerNames].map(normalizeName)))
      byName.set(name, [...(byName.get(name) ?? []), p]);

  // Image URL → the places its pages link to.
  const placesOfPage = new Map<string, Set<string>>();
  for (const l of links?.pagePlaces ?? [])
    placesOfPage.set(l.page_url, (placesOfPage.get(l.page_url) ?? new Set()).add(l.place_id));
  const linkedOf = new Map<string, Set<string>>();
  for (const e of links?.frontier ?? [])
    for (const image of e.images ?? []) {
      const set = linkedOf.get(image.url) ?? new Set<string>();
      for (const id of placesOfPage.get(e.url) ?? []) set.add(id);
      linkedOf.set(image.url, set);
    }

  /** `imageUrl` turns on tie-break 2; without it only 1 and 3 apply. */
  return (name: string, imageUrl?: string): string | undefined => {
    const key = normalizeName(name);
    const all = byName.get(key) ?? [];
    const linked = imageUrl === undefined ? undefined : linkedOf.get(imageUrl);
    return (
      single(all) ??
      (linked ? single(all.filter((p) => linked.has(p.id))) : undefined) ??
      single(all.filter((p) => normalizeName(p.name) === key))
    );
  };
};
