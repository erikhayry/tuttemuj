/** Collection-book cards ("Samla platser"): one per located place, counts and our own short line. */
import type {
  GazetteerKind,
  ImageClassification,
  PageExtraction,
  PhotoSpot,
  PlaceCard,
  QuizQuestion,
} from "@tuttemuj/schema";
import { cardLineFor, lineFacts } from "./card-line.ts";
import { SKIP_PAGE_TYPES } from "./quiz-common.ts";
import type { PlaceLookup } from "./shared.ts";

/** Our Swedish word for each kind, starting the card line. */
const KIND_LABEL: Record<GazetteerKind, string> = {
  street: "Gata",
  building: "Byggnad",
  farm: "Gård",
  district: "Stadsdel",
  landmark: "Plats",
  waterbody: "Vatten",
  island: "Ö",
  village: "By",
  address: "Adress",
  other: "Plats",
};

/** How good a photo is for a card: surely a photo, with a building in it. Jev probabilities, 0–1. */
const imageScore = (c: ImageClassification): number =>
  "skipped" in c ? 0 : Math.round(c.photo * c.buildingVisible * 1000) / 1000;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Byggnad på 12 sidor, bl.a. skola och bank, händelser 1850–1990." Only counts and data words. */
const cardLine = (kind: GazetteerKind, pages: number, uses: string[], years?: PlaceCard["years"]) =>
  [
    `${KIND_LABEL[kind]} på ${plural(pages, "sida", "sidor")}`,
    uses.length > 0 ? `, bl.a. ${uses.slice(0, 2).join(" och ")}` : "",
    years
      ? `, händelser ${years.from === years.to ? years.from : `${years.from}–${years.to}`}`
      : "",
    ".",
  ].join("");

export function placeCards(
  pages: readonly PageExtraction[],
  lookup: PlaceLookup,
  quiz: readonly QuizQuestion[],
  spots: readonly PhotoSpot[],
  classes: readonly ImageClassification[],
  /** Use → its synonym group word (`synonymCanon`), so "skola" and "folkskola" count once. */
  canon: (use: string) => string,
): PlaceCard[] {
  const events = new Map<string, Set<string>>();
  const years = new Map<string, number[]>();
  const people = new Map<string, Set<string>>();
  const uses = new Map<string, Map<string, number>>();
  const add = <V>(m: Map<string, V>, id: string, init: () => V): V => {
    const v = m.get(id) ?? init();
    m.set(id, v);
    return v;
  };
  for (const page of pages) {
    if (page.pageType && SKIP_PAGE_TYPES.has(page.pageType)) continue;
    for (const e of page.events)
      for (const name of e.places)
        for (const id of lookup.idsFor(page, name)) {
          add(events, id, () => new Set()).add(`${e.title}\n${e.date?.year ?? ""}`);
          if (e.date) add(years, id, () => []).push(e.date.year);
        }
    for (const r of page.relations ?? [])
      for (const id of lookup.idsFor(page, r.place)) add(people, id, () => new Set()).add(r.person);
    for (const m of page.places)
      for (const u of m.uses ?? [])
        for (const id of lookup.idsFor(page, m.name)) {
          const counts = add(uses, id, () => new Map<string, number>());
          const w = canon(u.use.trim().toLowerCase());
          counts.set(w, (counts.get(w) ?? 0) + 1);
        }
  }
  const classOf = new Map(classes.map((c) => [c.url as string, c]));
  const spotsAt = Map.groupBy(spots, (s) => s.placeId);
  const questionsAt = Map.groupBy(quiz, (q) => q.placeId);
  const lines = lineFacts(pages, lookup);

  return [...lookup.located.values()]
    .map((place): PlaceCard => {
      const ys = years.get(place.id) ?? [];
      const span = ys.length > 0 ? { from: Math.min(...ys), to: Math.max(...ys) } : undefined;
      // Most-mentioned uses first, then by word, so the line is the same every build.
      const topUses = [...(uses.get(place.id) ?? new Map<string, number>())]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([w]) => w);
      const best = (spotsAt.get(place.id) ?? [])
        .map((s) => {
          const c = classOf.get(s.imageUrl);
          return { s, score: c ? imageScore(c) : 0 };
        })
        .sort((a, b) => b.score - a.score || a.s.imageUrl.localeCompare(b.s.imageUrl))[0];
      const fallback = cardLine(place.kind, place.pages.length, topUses, span);
      const line = cardLineFor(lines, place.id, place.mainPage, canon, fallback);
      return {
        placeId: place.id,
        name: place.name,
        kind: place.kind,
        point: place.location,
        facts: {
          pages: place.pages.length,
          events: events.get(place.id)?.size ?? 0,
          people: people.get(place.id)?.size ?? 0,
          uses: topUses.length,
          photos: spotsAt.get(place.id)?.length ?? 0,
          questions: questionsAt.get(place.id)?.length ?? 0,
        },
        line: line.text,
        lineSource: line.source,
        ...(line.url ? { lineUrl: line.url } : {}),
        ...(span ? { years: span } : {}),
        ...(best
          ? { image: { imageUrl: best.s.imageUrl, pageUrl: best.s.pageUrl, score: best.score } }
          : {}),
        sourceUrls: [...place.pages].sort(),
      };
    })
    .sort((a, b) => a.placeId.localeCompare(b.placeId));
}
