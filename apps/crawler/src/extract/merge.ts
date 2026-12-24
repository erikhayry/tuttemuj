import {
  type EventMention,
  type ImageFact,
  normalizeName,
  type PageExtractionDraft,
  type PersonMention,
  type PersonPlaceRelation,
  type PlaceMentionDraft,
} from "@tuttemuj/schema";

/**
 * Merge the drafts of one long page's parts (#108) into one draft, in part order.
 *
 * - Title, summary, page type and model come from part 1 (the skill writes the page summary there).
 * - People and places: one per normalized name (or alternate name). The record with the most
 *   filled-in fields wins; names, roles and uses of the others are added to it.
 * - Events: one per year + normalized title. Relations: one per person, place and relation, with
 *   the widest years. Images: one per `[bild n]` number, places joined.
 * - A comic candidate: the first "high" one, else the first one.
 * Names in events, relations and images are renamed to the kept record's name.
 */
export function mergeDrafts(parts: readonly PageExtractionDraft[]): PageExtractionDraft {
  const [first, ...rest] = parts;
  if (!first) throw new Error("mergeDrafts needs at least one draft");
  if (rest.length === 0) return first;
  const people = mergeByName(
    parts.flatMap((p) => p.people),
    mergePerson,
  );
  const places = mergeByName(
    parts.flatMap((p) => p.places),
    mergePlace,
  );
  const person = (n: string) => people.rename(n);
  const place = (n: string) => places.rename(n);

  const events = uniqueBy(
    parts.flatMap((p) => p.events),
    (e) => `${e.date?.year ?? ""}|${normalizeName(e.title)}`,
  ).map(
    (e): EventMention => ({
      ...e,
      people: dedupe(e.people.map(person)),
      places: dedupe(e.places.map(place)),
    }),
  );

  const relations = new Map<string, PersonPlaceRelation>();
  for (const r of parts.flatMap((p) => p.relations)) {
    const named = { ...r, person: person(r.person), place: place(r.place) };
    const key = `${named.person}|${named.place}|${r.relation}`;
    const old = relations.get(key);
    relations.set(key, old ? widen(old, named) : named);
  }

  const images = new Map<number, ImageFact>();
  for (const im of parts.flatMap((p) => p.images)) {
    const old = images.get(im.image);
    const places = dedupe([...(old?.places ?? []), ...im.places.map(place)]);
    const year = old?.year ?? im.year;
    images.set(im.image, { image: im.image, places, ...(year !== undefined ? { year } : {}) });
  }

  const comics = parts.flatMap((p) => (p.comicCandidate ? [p.comicCandidate] : []));
  const comic = comics.find((c) => c.potential === "high") ?? comics[0] ?? null;
  return {
    ...first,
    topics: dedupe(parts.flatMap((p) => p.topics)),
    people: people.records,
    places: places.records,
    events,
    relations: [...relations.values()],
    images: [...images.values()].sort((a, b) => a.image - b.image),
    comicCandidate: comic && {
      ...comic,
      characters: dedupe(comic.characters.map(person)),
      places: dedupe(comic.places.map(place)),
    },
  };
}

type Named = { name: string; alternateNames: readonly string[] };

/** Group records whose name or alternate names meet; `rename` maps any of those names to the kept one. */
function mergeByName<T extends Named>(all: readonly T[], merge: (a: T, b: T) => T) {
  const records: T[] = [];
  const index = new Map<string, number>(); // normalized name -> position in records
  for (const r of all) {
    const keys = [r.name, ...r.alternateNames].map(normalizeName);
    const at = keys.map((k) => index.get(k)).find((i) => i !== undefined);
    if (at === undefined) records.push(r);
    else records[at] = merge(records[at] as T, r);
    const pos = at ?? records.length - 1;
    for (const k of keys) if (!index.has(k)) index.set(k, pos);
  }
  return {
    records,
    rename: (name: string) => records[index.get(normalizeName(name)) ?? -1]?.name ?? name,
  };
}

/** How many fields are filled in: the richer record of two is kept. */
const richness = (r: object): number =>
  Object.values(r).filter((v) => v !== undefined && !(Array.isArray(v) && v.length === 0)).length;

/** The richer record, with the other's name and alternate names as alternate names. */
function richer<T extends Named>(a: T, b: T): T {
  const [keep, other] = richness(b) > richness(a) ? [b, a] : [a, b];
  const alternateNames = dedupe([
    ...keep.alternateNames,
    other.name,
    ...other.alternateNames,
  ]).filter((n) => normalizeName(n) !== normalizeName(keep.name));
  return { ...other, ...keep, alternateNames };
}

const mergePerson = (a: PersonMention, b: PersonMention): PersonMention => ({
  ...richer(a, b),
  roles: dedupe([...a.roles, ...b.roles]),
});

function mergePlace(a: PlaceMentionDraft, b: PlaceMentionDraft): PlaceMentionDraft {
  const uses = uniqueBy([...(a.uses ?? []), ...(b.uses ?? [])], (u) => JSON.stringify(u));
  return { ...richer(a, b), ...(uses.length ? { uses } : {}) };
}

/** The same relation from two parts: the widest years either states. */
function widen(a: PersonPlaceRelation, b: PersonPlaceRelation): PersonPlaceRelation {
  const starts = [a.startYear, b.startYear].filter((y) => y !== undefined);
  const ends = [a.endYear, b.endYear].filter((y) => y !== undefined);
  return {
    ...a,
    ...(starts.length ? { startYear: Math.min(...starts) } : {}),
    ...(ends.length ? { endYear: Math.max(...ends) } : {}),
  };
}

const dedupe = (xs: readonly string[]): string[] => uniqueBy(xs, normalizeName);

function uniqueBy<T>(xs: readonly T[], key: (x: T) => string): T[] {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = key(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
