/**
 * Count the derived facts each place entity has across the analysed pages (events, relations,
 * uses, image facts, stories, name origin). Used by `places:top` and the data health report.
 */
import {
  normalizeName,
  type PageExtraction,
  type PlaceEntity,
  type PlaceFactCounts,
  type TopPlace,
} from "@tuttemuj/schema";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const empty = (): Mutable<PlaceFactCounts> => ({
  pages: 0,
  events: 0,
  eventsWithDay: 0,
  relations: 0,
  uses: 0,
  images: 0,
  stories: 0,
  nameOrigin: 0,
  total: 0,
});

/**
 * A resolver for one page: a place name as written on that page → the entity id. Only entities
 * that list the page are candidates, so the same name on two pages can be two places.
 */
function resolverFor(page: PageExtraction, onPage: readonly PlaceEntity[]) {
  const byName = new Map<string, string>();
  for (const e of onPage)
    for (const n of [e.name, ...e.aliases, ...e.gazetteerNames]) byName.set(normalizeName(n), e.id);
  // A mention's alternate names point at the same entity as its main name.
  for (const m of page.places) {
    const id = [m.name, ...m.alternateNames].map((n) => byName.get(normalizeName(n))).find(Boolean);
    if (id) byName.set(normalizeName(m.name), id);
  }
  return (name: string): string | undefined => byName.get(normalizeName(name));
}

export function countPlaceFacts(
  pages: readonly PageExtraction[],
  places: readonly PlaceEntity[],
): Map<string, PlaceFactCounts> {
  const byPage = new Map<string, PlaceEntity[]>();
  const counts = new Map<string, Mutable<PlaceFactCounts>>();
  for (const p of places) {
    counts.set(p.id, { ...empty(), pages: p.pages.length });
    for (const url of p.pages) byPage.set(url, [...(byPage.get(url) ?? []), p]);
  }

  for (const page of pages) {
    const onPage = byPage.get(page.sourceUrl);
    if (!onPage) continue;
    const resolve = resolverFor(page, onPage);
    const bump = (name: string, f: (c: Mutable<PlaceFactCounts>) => void) => {
      const id = resolve(name);
      const c = id && counts.get(id);
      if (c) f(c);
    };
    for (const ev of page.events)
      for (const n of new Set(ev.places))
        bump(n, (c) => {
          c.events++;
          if (ev.date?.month !== undefined && ev.date.day !== undefined) c.eventsWithDay++;
        });
    for (const r of page.relations ?? []) bump(r.place, (c) => c.relations++);
    for (const m of page.places) {
      bump(m.name, (c) => {
        c.uses += m.uses?.length ?? 0;
        if (m.nameOrigin) c.nameOrigin = 1;
      });
    }
    for (const img of page.images ?? [])
      for (const n of new Set(img.places)) bump(n, (c) => c.images++);
    if (page.pageType === "story")
      for (const e of onPage) {
        const c = counts.get(e.id);
        if (c) c.stories++;
      }
  }

  for (const c of counts.values())
    c.total = c.events + c.relations + c.uses + c.images + c.stories + c.nameOrigin;
  return counts;
}

/** Places ranked by fact total, then by pages; ties broken by id so the file is stable. */
export function rankTopPlaces(
  places: readonly PlaceEntity[],
  counts: Map<string, PlaceFactCounts>,
  limit: number,
): TopPlace[] {
  return places
    .map(
      (p): TopPlace => ({
        id: p.id,
        name: p.name,
        kind: p.kind,
        ...(p.location ? { location: p.location } : {}),
        facts: counts.get(p.id) ?? empty(),
        sourceUrls: new Set(p.pages).size,
      }),
    )
    .sort(
      (a, b) =>
        b.facts.total - a.facts.total || b.facts.pages - a.facts.pages || a.id.localeCompare(b.id),
    )
    .slice(0, limit);
}
