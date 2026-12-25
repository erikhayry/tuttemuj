/**
 * Theme tags for located places (PlaceEntity ids), from the page tags and the extracted events.
 * A place gets a theme when:
 *  1. its own name or alias matches the theme words (e.g. "Järnvägsstationen"), or
 *  2. an event in the theme's years names it (a battle in 1808 at Jutas, the 1858 fire), or
 *  3. it is on at least MIN_PAGES theme pages and at least SHARE of its pages have the theme.
 */
import type { PageExtraction, PlaceEntity, Theme } from "@tuttemuj/schema";
import { eventThemes, THEME_RULES, THEMES } from "./theme-rules.ts";

const MIN_PAGES = 3;
const SHARE = 0.5;

const norm = (s: string) => s.trim().toLowerCase();

export const placeThemes = (
  places: readonly PlaceEntity[],
  pages: readonly PageExtraction[],
  pageTags: ReadonlyMap<string, readonly Theme[]>,
): Map<string, Set<Theme>> => {
  const out = new Map<string, Set<Theme>>();
  const add = (id: string, t: Theme) => {
    const set = out.get(id) ?? new Set<Theme>();
    set.add(t);
    out.set(id, set);
  };

  // name → places with that name or alias; a page mention is resolved to the one listing that page.
  const byName = new Map<string, PlaceEntity[]>();
  for (const p of places) {
    for (const n of new Set([p.name, ...p.aliases].map(norm))) {
      byName.set(n, [...(byName.get(n) ?? []), p]);
    }
  }
  const resolve = (name: string, url: string) =>
    byName.get(norm(name))?.find((p) => p.pages.includes(url));

  for (const p of places) {
    // Rule 1: the name itself.
    for (const t of THEMES) {
      if ([p.name, ...p.aliases].some((n) => THEME_RULES[t].words.test(n))) add(p.id, t);
    }
    // Rule 3: most of its pages carry the theme.
    for (const t of THEMES) {
      const n = p.pages.filter((u) => pageTags.get(u)?.includes(t)).length;
      if (n >= MIN_PAGES && n / p.pages.length >= SHARE) add(p.id, t);
    }
  }

  // Rule 2: places named by a theme event.
  for (const page of pages) {
    for (const e of page.events) {
      const themes = eventThemes(e);
      if (themes.length === 0) continue;
      for (const name of e.places) {
        const place = resolve(name, page.sourceUrl);
        if (place) for (const t of themes) add(place.id, t);
      }
    }
  }
  return out;
};
