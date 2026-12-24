import { normalizeName, type PageExtraction, type PlaceEntity } from "@tuttemuj/schema";

/** Page types that are about many places at once, so never a place's own page if anything else is. */
const OVERVIEW = new Set<string>(["map", "list", "menu", "empty"]);

type Page = Pick<
  PageExtraction,
  "sourceUrl" | "title" | "pageType" | "places" | "events" | "relations" | "images"
>;

/**
 * How central a place is on one page: the title names it (strongest), and the page holds facts
 * about it (description, uses, name origin, events, person relations, images); stories and
 * articles get a bonus over photo pages. Spread over fewer places scores higher, so a page about the place beats a page that mentions it among many.
 */
export const centrality = (page: Page, names: ReadonlySet<string>): number => {
  const has = (n: string) => names.has(normalizeName(n));
  const mentions = page.places.filter((m) => [m.name, ...m.alternateNames].some(has));
  if (mentions.length === 0) return -1;
  const title = normalizeName(page.title);
  const inTitle = [...names].some((n) => n.length > 2 && title.includes(n));
  const facts =
    mentions.reduce(
      (s, m) => s + (m.description ? 1 : 0) + (m.uses?.length ?? 0) + (m.nameOrigin ? 2 : 0),
      0,
    ) +
    page.events.filter((e) => e.places.some(has)).length +
    (page.relations ?? []).filter((r) => has(r.place)).length +
    // Capped: a postcard series lists the place on every card, which is not more about it.
    Math.min(3, (page.images ?? []).filter((i) => i.places.some(has)).length);
  const prose = page.pageType === "story" || page.pageType === "article" ? 3 : 0;
  return (inTitle ? 10 : 0) + facts + prose + 5 / Math.max(1, page.places.length);
};

/**
 * The page to link a place's marker or card to: highest `centrality`, overview pages (maps,
 * lists, menus) only if nothing else mentions it; ties go to the shorter URL, then by URL.
 */
export const pickMainPage = (place: PlaceEntity, byUrl: ReadonlyMap<string, Page>): string => {
  const names = new Set([place.name, ...place.aliases].map(normalizeName));
  const scored = place.pages.map((url) => {
    const page = byUrl.get(url);
    const score = page ? centrality(page, names) : -1;
    const overview = page?.pageType !== undefined && OVERVIEW.has(page.pageType);
    return { url, score: overview ? score - 1000 : score };
  });
  scored.sort(
    (a, b) => b.score - a.score || a.url.length - b.url.length || a.url.localeCompare(b.url),
  );
  return scored[0]?.url ?? (place.pages[0] as string);
};
