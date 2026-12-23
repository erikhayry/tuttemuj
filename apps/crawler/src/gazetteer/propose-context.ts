// What Claude gets about one unlocated place, to propose a point for it: what the analysed pages
// say, which located places they mention with it, a few lines of page text around the name, and
// OpenStreetMap hits for its names. Printed only, never written to disk: the snippets are page text.
import type { GazetteerEntry, PageExtraction, SourceUrl } from "@tuttemuj/schema";
import type { PageCache } from "../cache.ts";
import { parsePage } from "../parse.ts";
import { normalizeName } from "./build.ts";
import { type OsmHit, searchOsm } from "./nominatim.ts";
import type { UnlocatedPlace } from "./unlocated.ts";

const MAX_FACT_PAGES = 6;
const MAX_NEIGHBOURS = 8;
const MAX_SNIPPET_PAGES = 4;
const SNIPPETS_PER_PAGE = 2;
const SNIPPET_RADIUS = 180;
const MAX_OSM_QUERIES = 3;

export type ProposeContext = {
  name: string;
  kind: string;
  alternateNames: string[];
  note?: string;
  pageCount: number;
  facts: { url: string; title: string; description?: string; address?: string }[];
  /** Located places named on the same pages, most shared pages first. */
  neighbours: { name: string; lat: number; lng: number; pages: number }[];
  snippets: { url: string; text: string }[];
  osm: { query: string; hits: OsmHit[] }[];
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Lines of `text` around each of `names`, at most `max`. */
const snippetsOf = (text: string, names: string[], max: number): string[] => {
  const pattern = new RegExp(names.map(escapeRegex).join("|"), "giu");
  const found: string[] = [];
  let end = -1;
  for (const m of text.matchAll(pattern)) {
    if (m.index < end) continue;
    const start = Math.max(0, m.index - SNIPPET_RADIUS);
    end = m.index + m[0].length + SNIPPET_RADIUS;
    found.push(text.slice(start, end));
    if (found.length >= max) break;
  }
  return found;
};

export async function proposeContext(opts: {
  place: UnlocatedPlace;
  entry: GazetteerEntry;
  pages: Map<string, PageExtraction>;
  cache: PageCache;
  userAgent: string;
}): Promise<ProposeContext> {
  const { place, entry, cache } = opts;
  const names = [entry.name, ...(entry.alternateNames ?? [])];
  const own = new Set(names.map(normalizeName));
  const isOwn = (n: string) => own.has(normalizeName(n));
  const pages = place.pages.flatMap((p) => opts.pages.get(p) ?? []);
  const inTitle = (p: PageExtraction) =>
    names.some((n) => normalizeName(p.title).includes(normalizeName(n)));
  // Pages named after the place first, then those with the fewest other places.
  pages.sort(
    (a, b) => Number(inTitle(b)) - Number(inTitle(a)) || a.places.length - b.places.length,
  );

  const facts = pages.slice(0, MAX_FACT_PAGES).map((page) => {
    const mention = page.places.find((p) => [p.name, ...p.alternateNames].some(isOwn));
    return {
      url: page.sourceUrl,
      title: page.title,
      ...(mention?.description ? { description: mention.description } : {}),
      ...(mention?.address ? { address: mention.address } : {}),
    };
  });

  const shared = new Map<string, { lat: number; lng: number; pages: number }>();
  for (const page of pages) {
    const seen = new Set<string>();
    for (const p of page.places) {
      if (!p.geo || isOwn(p.name) || seen.has(p.geo.gazetteerName)) continue;
      seen.add(p.geo.gazetteerName);
      const n = shared.get(p.geo.gazetteerName) ?? { lat: p.geo.lat, lng: p.geo.lng, pages: 0 };
      n.pages++;
      shared.set(p.geo.gazetteerName, n);
    }
  }
  const neighbours = [...shared]
    .map(([name, n]) => ({ name, ...n }))
    .sort((a, b) => b.pages - a.pages)
    .slice(0, MAX_NEIGHBOURS);

  const snippets: ProposeContext["snippets"] = [];
  for (const page of pages.slice(0, MAX_SNIPPET_PAGES)) {
    const html = await cache.read(page.sourceUrl as SourceUrl);
    if (!html) continue;
    const { text } = parsePage(html, page.sourceUrl as SourceUrl);
    for (const s of snippetsOf(text, names, SNIPPETS_PER_PAGE))
      snippets.push({ url: page.sourceUrl, text: s });
  }

  const osm: ProposeContext["osm"] = [];
  for (const query of names.slice(0, MAX_OSM_QUERIES)) {
    osm.push({ query, hits: await searchOsm(query, opts.userAgent) });
  }

  return {
    name: entry.name,
    kind: entry.kind,
    alternateNames: [...(entry.alternateNames ?? [])],
    ...(entry.note ? { note: entry.note } : {}),
    pageCount: place.pageCount,
    facts,
    neighbours,
    snippets,
    osm,
  };
}
