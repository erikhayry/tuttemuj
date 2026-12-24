/**
 * Everything the gem scorers look up, built once from the offline files in data/. Pure: no I/O, so
 * the same input always gives the same gems.
 */
import {
  type FrontierEntry,
  type GeoPoint,
  type ImageClassification,
  type ImageReview,
  type ImageScene,
  normalizeName,
  type PageExtraction,
  type PageGroup,
  type PersonEntity,
  type PlaceEntity,
  type Viewpoint,
} from "@tuttemuj/schema";
import type { SensitiveFilter } from "../game/sensitive.ts";

export type LocatedPlace = PlaceEntity & { location: GeoPoint };

export type GemInput = {
  pages: readonly PageExtraction[];
  places: readonly PlaceEntity[];
  people: readonly PersonEntity[];
  groups: readonly PageGroup[];
  frontier: readonly FrontierEntry[];
  imageClasses: readonly ImageClassification[];
  scenes: readonly ImageScene[];
  imageReviews: readonly ImageReview[];
  /** What must never become a gem (#210). */
  sensitive: SensitiveFilter;
  /** Named photo spots (#219). */
  viewpoints: readonly Viewpoint[];
};

export type GemContext = ReturnType<typeof buildContext>;

export function buildContext(input: GemInput) {
  const located = new Map<string, LocatedPlace>();
  for (const p of input.places) if (p.location) located.set(p.id, p as LocatedPlace);

  // page URL → normalized name → located place ids (same matching as the loader's placeIndex).
  const index = new Map<string, Map<string, Set<string>>>();
  for (const place of located.values()) {
    for (const url of place.pages) {
      const byName = index.get(url) ?? new Map<string, Set<string>>();
      index.set(url, byName);
      for (const name of [place.name, ...place.aliases].map(normalizeName))
        byName.set(name, (byName.get(name) ?? new Set()).add(place.id));
    }
  }

  /** Located place ids a name on this page stands for, using all of the mention's names. Sorted. */
  const placeIdsFor = (page: PageExtraction, name: string): string[] => {
    const mention = page.places.find((p) => p.name === name);
    const byName = index.get(page.sourceUrl);
    const ids = new Set<string>();
    for (const key of [name, ...(mention?.alternateNames ?? [])].map(normalizeName))
      for (const id of byName?.get(key) ?? []) ids.add(id);
    return [...ids].sort();
  };

  /**
   * Like `placeIdsFor`, but the mention's other names count only when its own name matches nothing.
   * For owner spans (#203): "Haralds kvarn" with the other name "Harald" is the mill, not the farm.
   */
  const ownPlaceIdsFor = (page: PageExtraction, name: string): string[] => {
    const own = index.get(page.sourceUrl)?.get(normalizeName(name));
    return own?.size ? [...own].sort() : placeIdsFor(page, name);
  };

  // Gazetteer name or alias → located place id, for names in image scenes (#131). A name that two
  // located places share is left out: we never guess which one.
  const byGazetteerName = new Map<string, string | null>();
  for (const place of located.values())
    for (const name of new Set([place.name, ...place.aliases].map(normalizeName))) {
      const had = byGazetteerName.get(name);
      byGazetteerName.set(name, had === undefined || had === place.id ? place.id : null);
    }
  const placeIdByName = (name: string): string | undefined =>
    byGazetteerName.get(normalizeName(name)) ?? undefined;

  // Translations and variants: facts are taken from the primary page only.
  const duplicates = new Set(input.groups.flatMap((g) => g.duplicates.map((d) => d.url)));

  // Large images per page, numbered like the `[bild n]` markers, and on how many pages each is.
  const imagesOf = new Map<string, readonly string[]>();
  const pagesPerImage = new Map<string, number>();
  for (const entry of input.frontier) {
    const urls = (entry.images ?? []).map((i) => i.url);
    imagesOf.set(entry.url, urls);
    for (const url of new Set(urls)) pagesPerImage.set(url, (pagesPerImage.get(url) ?? 0) + 1);
  }

  const classOf = new Map(input.imageClasses.map((c) => [c.url as string, c]));
  const sceneOf = new Map(input.scenes.map((s) => [s.url as string, s]));
  const reviewOf = new Map(input.imageReviews.map((r) => [r.url as string, r]));

  // Pages per person name (canonical name and aliases), for "≥ 2 pages agree".
  const pagesPerPerson = new Map<string, number>();
  for (const person of input.people)
    for (const name of [person.name, ...person.aliases].map(normalizeName))
      pagesPerPerson.set(name, Math.max(pagesPerPerson.get(name) ?? 0, person.pages.length));

  return {
    pages: input.pages.filter((p) => !duplicates.has(p.sourceUrl)),
    located,
    placeIdsFor,
    ownPlaceIdsFor,
    placeIdByName,
    imagesOf,
    pagesPerImage,
    classOf,
    sceneOf,
    reviewOf,
    pagesPerPerson,
    sensitive: input.sensitive,
    viewpoints: input.viewpoints,
  };
}
