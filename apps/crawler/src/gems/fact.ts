/**
 * Fact gems: one per located place, built from what all pages say about it.
 * Score (docs/gamification.md): name origin +3; oldest dated event at the place +2; that event has
 * an exact day before 1900 +2; owners span ≥ 100 years on one page +2. The why-line only uses facts from the
 * gem's own `sourceUrl`, so the link always backs up what we say.
 */
import type { EventMention, GemCandidate, GemScorePart, PageExtraction } from "@tuttemuj/schema";
import type { GemContext } from "./context.ts";

type Dated = { page: PageExtraction; event: EventMention; key: string };
type PlaceFacts = {
  origins: { page: PageExtraction; origin: string }[];
  events: Dated[];
  /** Owner years per page: a span is only counted within one page (#203). */
  ownerYears: Map<string, number[]>;
};

/** "Namnet är okänt" is no gem. */
const UNKNOWN = /okän|oklar|osäker/i;

const MONTHS =
  "januari februari mars april maj juni juli augusti september oktober november december";

/** Our own date wording, never the page's `text`. */
const formatDate = ({ year, month, day, circa }: NonNullable<EventMention["date"]>): string => {
  const m = month ? MONTHS.split(" ")[month - 1] : undefined;
  const d = day && m ? `${day} ${m} ${year}` : m ? `${m} ${year}` : `${year}`;
  return circa ? `ca ${d}` : d;
};

// Sorts by year, month, day, then URL: a fixed order, so the oldest event is always the same one.
const sortKey = (page: PageExtraction, e: EventMention): string => {
  const d = e.date;
  const pad = (n: number | undefined, w: number) => String(n ?? 0).padStart(w, "0");
  return `${pad((d?.year ?? 0) + 5000, 5)}${pad(d?.month, 2)}${pad(d?.day, 2)} ${page.sourceUrl}`;
};

function collect(ctx: GemContext): Map<string, PlaceFacts> {
  const facts = new Map<string, PlaceFacts>();
  const of = (id: string): PlaceFacts => {
    const f: PlaceFacts = facts.get(id) ?? { origins: [], events: [], ownerYears: new Map() };
    facts.set(id, f);
    return f;
  };
  for (const page of ctx.pages) {
    for (const m of page.places)
      if (
        m.nameOrigin &&
        !UNKNOWN.test(m.nameOrigin) &&
        !ctx.sensitive.text(page.sourceUrl, m.nameOrigin)
      )
        for (const id of ctx.placeIdsFor(page, m.name))
          of(id).origins.push({ page, origin: m.nameOrigin });
    for (const event of page.events)
      if (event.date && !event.date.circa && !ctx.sensitive.event(page.sourceUrl, event))
        for (const id of new Set(event.places.flatMap((n) => ctx.placeIdsFor(page, n))))
          of(id).events.push({ page, event, key: sortKey(page, event) });
    for (const r of page.relations ?? [])
      if (r.relation === "owned")
        for (const id of ctx.ownPlaceIdsFor(page, r.place)) {
          const years = of(id).ownerYears;
          const list = years.get(page.sourceUrl) ?? [];
          years.set(page.sourceUrl, list);
          for (const y of [r.startYear, r.endYear]) if (y !== undefined) list.push(y);
        }
  }
  return facts;
}

export function factCandidates(ctx: GemContext): GemCandidate[] {
  const out: GemCandidate[] = [];
  for (const [placeId, f] of [...collect(ctx)].sort(([a], [b]) => a.localeCompare(b))) {
    const place = ctx.located.get(placeId);
    if (!place) continue;
    const origin = f.origins.sort((a, b) => a.page.sourceUrl.localeCompare(b.page.sourceUrl))[0];
    const oldest = f.events.sort((a, b) => a.key.localeCompare(b.key))[0];
    const date = oldest?.event.date;

    const parts: GemScorePart[] = [];
    if (origin) parts.push({ label: "namnets ursprung", points: 3 });
    if (oldest) parts.push({ label: "äldsta daterade händelse", points: 2 });
    if (date?.day !== undefined && date.year < 1900)
      parts.push({ label: "exakt dag före 1900", points: 2 });
    // The longest span one page gives. Across pages the years can belong to different places that
    // share a name (harald's aliases cover farms in Forsby, Soklot and Jeppo), and the span is not
    // backed by any one link. Was 382 years for harald (1549 on one page, 1931 on another).
    const span = Math.max(
      0,
      ...[...f.ownerYears.values()].map((ys) =>
        ys.length ? Math.max(...ys) - Math.min(...ys) : 0,
      ),
    );
    if (span >= 100) parts.push({ label: `ägare under ${span} år`, points: 2 });

    const source = origin?.page ?? oldest?.page;
    if (!source) continue;
    const lines: string[] = [];
    if (origin)
      lines.push(/^namnet/i.test(origin.origin) ? origin.origin : `Namnet: ${origin.origin}`);
    if (oldest && date && oldest.page === source)
      lines.push(`Äldsta händelsen här: ${oldest.event.title} (${formatDate(date)})`);
    out.push({
      kind: "fact",
      placeId,
      point: place.location,
      sourceUrl: source.sourceUrl,
      why: lines.join(". "),
      score: Math.min(
        10,
        parts.reduce((n, p) => n + p.points, 0),
      ),
      parts,
    });
  }
  return out;
}
