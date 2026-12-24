/** "När"-questions: the year of a dated event at a located place. */
import { normalizeName, type PageExtraction, type QuizQuestion } from "@tuttemuj/schema";
import { makeQuestion, SKIP_PAGE_TYPES } from "./quiz-common.ts";
import { type PlaceLookup, seededOrder } from "./shared.ts";

const THIS_YEAR = new Date().getUTCFullYear();
const OFFSETS = Array.from({ length: 51 }, (_, i) => i + 10).flatMap((d) => [-d, d]);

/** 2–3 wrong years 10–60 years from the answer, at least 5 years apart, never in the future. */
export const wrongYears = (seed: string, year: number): string[] => {
  const picked: number[] = [];
  for (const d of seededOrder(seed, OFFSETS, String)) {
    const y = year + d;
    if (y > THIS_YEAR || picked.some((p) => Math.abs(p - y) < 5)) continue;
    picked.push(y);
    if (picked.length === 3) break;
  }
  return picked.map(String);
};

type Candidate = { placeId: string; place: string; title: string; year: number; sourceUrl: string };

/**
 * One question per exact-year event (no "ca", no span) at each located place it names. An event
 * whose title holds a number is left out (it may give the year away). A title asked at one place
 * with two different years is ambiguous and dropped.
 */
export function whenQuestions(
  pages: readonly PageExtraction[],
  lookup: PlaceLookup,
): QuizQuestion[] {
  const candidates: Candidate[] = [];
  for (const page of pages) {
    if (page.pageType && SKIP_PAGE_TYPES.has(page.pageType)) continue;
    for (const event of page.events) {
      const d = event.date;
      if (!d || d.circa || d.endYear !== undefined || /\d{3}/.test(event.title)) continue;
      // Each place once, named as the page names it (the first of its names in the event).
      const names = new Map<string, string>();
      for (const name of event.places)
        for (const id of lookup.idsFor(page, name)) if (!names.has(id)) names.set(id, name);
      for (const [placeId, place] of names)
        candidates.push({
          placeId,
          place,
          title: event.title,
          year: d.year,
          sourceUrl: page.sourceUrl,
        });
    }
  }

  const yearsOf = new Map<string, Set<number>>();
  const key = (c: Candidate) => `${c.placeId}\n${normalizeName(c.title)}`;
  for (const c of candidates) yearsOf.set(key(c), (yearsOf.get(key(c)) ?? new Set()).add(c.year));

  return candidates
    .filter((c) => yearsOf.get(key(c))?.size === 1)
    .map((c) => {
      const answer = String(c.year);
      return makeQuestion({
        kind: "when",
        placeId: c.placeId,
        prompt: `${c.place}: vilket år? ${c.title.replace(/[.!?]+$/, "")}.`,
        answer,
        options: wrongYears(`${c.placeId}${c.sourceUrl}${c.title}`, c.year),
        sourceUrl: c.sourceUrl,
      });
    })
    .filter((q) => q.options.length >= 2);
}
