/**
 * The card's own line (#188): what the place was, in our own words, instead of "Adress på 1 sida".
 * First choice that exists: the place's description, its uses with years, a story pitch that
 * names it, else the count template. All three come from our extractions (our own words), and
 * the description and pitch carry the page they came from as `lineUrl`.
 */
import type { PageExtraction, PlaceCard } from "@tuttemuj/schema";
import { SKIP_PAGE_TYPES, timePhrase } from "./quiz-common.ts";
import type { PlaceLookup } from "./shared.ts";

const MAX = 140;
type Line = { readonly text: string; readonly source: PlaceCard["lineSource"]; url?: string };
type Found = { readonly text: string; readonly url: string };
type DatedUse = { readonly use: string; readonly phrase: string; readonly year: number };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const sentence = (s: string) => {
  const t = clean(s);
  const first = t.length > MAX ? (t.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? t) : t;
  const cap = first.charAt(0).toUpperCase() + first.slice(1);
  return /[.!?]$/.test(cap) ? cap : `${cap}.`;
};
/** Words that only make sense next to the page (its photo, its letter writer): not alone on a card. */
const NEEDS_PAGE =
  /\b(bild(en|erna)?|foto(t|graf)|insändare(n|ns)?|artikel(n)?|texten|ovan|nedan)\b/i;
/** Too short to say anything, only an address or a number, or leaning on the page. */
const useful = (s: string, address?: string) =>
  s.length >= 12 &&
  s.length <= MAX &&
  !/^[\d\s,.:-]+$/.test(s) &&
  s !== address &&
  !/^\S+ i Nykarleby\.$/i.test(s) && // "Gata i Nykarleby." says nothing
  !NEEDS_PAGE.test(s);

/** Gather descriptions, dated uses and pitches per place id from every page. */
export const lineFacts = (pages: readonly PageExtraction[], lookup: PlaceLookup) => {
  const descriptions = new Map<string, Found[]>();
  const dated = new Map<string, DatedUse[]>();
  const pitches = new Map<string, Found[]>();
  const push = <V>(m: Map<string, V[]>, id: string, v: V) => m.set(id, [...(m.get(id) ?? []), v]);
  for (const page of pages) {
    if (page.pageType && SKIP_PAGE_TYPES.has(page.pageType)) continue;
    for (const m of page.places)
      for (const id of lookup.idsFor(page, m.name)) {
        const d = m.description && sentence(m.description);
        if (d && useful(d, m.address)) push(descriptions, id, { text: d, url: page.sourceUrl });
        for (const u of m.uses ?? []) {
          const phrase = timePhrase(u);
          const year = u.startYear ?? u.endYear;
          if (phrase && year !== undefined)
            push(dated, id, { use: clean(u.use).toLowerCase(), phrase, year });
        }
      }
    const comic = page.comicCandidate;
    if (comic)
      for (const name of comic.places)
        for (const id of lookup.idsFor(page, name)) {
          const p = sentence(comic.pitch);
          if (p.length <= MAX) push(pitches, id, { text: p, url: page.sourceUrl });
        }
  }
  return { descriptions, dated, pitches };
};
export type LineFacts = ReturnType<typeof lineFacts>;

/** The main page's text first, then the most repeated, then the shortest, then by URL: stable. */
const pick = (found: readonly Found[] | undefined, mainPage?: string) => {
  if (!found || found.length === 0) return undefined;
  const times = Map.groupBy(found, (f) => f.text);
  return [...found].sort(
    (a, b) =>
      Number(b.url === mainPage) - Number(a.url === mainPage) ||
      (times.get(b.text)?.length ?? 0) - (times.get(a.text)?.length ?? 0) ||
      a.text.length - b.text.length ||
      a.url.localeCompare(b.url) ||
      a.text.localeCompare(b.text),
  )[0];
};

/** "Bageri 1890–1920, skola från 1925." Up to three uses by first year, one per synonym group. */
const usesLine = (uses: readonly DatedUse[] | undefined, canon: (use: string) => string) => {
  const byGroup = new Map<string, DatedUse>();
  for (const u of [...(uses ?? [])].sort(
    (a, b) => a.year - b.year || a.phrase.localeCompare(b.phrase) || a.use.localeCompare(b.use),
  ))
    if (!byGroup.has(canon(u.use))) byGroup.set(canon(u.use), u);
  let text = "";
  for (const u of [...byGroup.values()].slice(0, 3)) {
    const next = `${text ? `${text}, ` : ""}${u.use} ${u.phrase}`;
    if (next.length + 1 > MAX) break;
    text = next;
  }
  return text ? sentence(text) : undefined;
};

export const cardLineFor = (
  facts: LineFacts,
  id: string,
  mainPage: string | undefined,
  canon: (use: string) => string,
  fallback: string,
): Line => {
  const d = pick(facts.descriptions.get(id), mainPage);
  if (d) return { text: d.text, source: "description", url: d.url };
  const u = usesLine(facts.dated.get(id), canon);
  if (u) return { text: u, source: "uses" };
  const p = pick(facts.pitches.get(id), mainPage);
  if (p) return { text: p.text, source: "pitch", url: p.url };
  return { text: fallback, source: "counts" };
};
