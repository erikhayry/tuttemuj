/** "Vad"-questions: what a located place was used for ("Vad fanns här förr?"). */
import type { PageExtraction, QuizQuestion, UseSynonymGroup } from "@tuttemuj/schema";
import { makeQuestion, SKIP_PAGE_TYPES, type Span, timePhrase } from "./quiz-common.ts";
import { type PlaceLookup, seededOrder } from "./shared.ts";

type Candidate = Span & { placeId: string; place: string; use: string; sourceUrl: string };

/** Wrong options come only from uses seen at this many places, so they are plain and believable. */
const COMMON = 3;

const clean = (use: string): string => use.trim().toLowerCase();

/**
 * A use's group word from data/sources/use-synonyms.json ("folkskola" → "skola"), or the use itself.
 * Uses are compared by group, so no wrong option is half right ("skola" when the answer is "folkskola").
 */
export const synonymCanon = (groups: readonly UseSynonymGroup[]) => {
  const canon = new Map<string, string>();
  for (const g of groups) for (const u of [g.canonical, ...g.uses]) canon.set(u, g.canonical);
  return (use: string): string => canon.get(use) ?? use;
};

/**
 * One question per place use: "Vad fanns vid X 1900–1920?", or "Vad fanns förr vid X?" without
 * years. A place may have had several uses, so the question is "which of these": wrong options are
 * common uses in town that this place never had (on any page), so only the answer fits.
 */
export function whatQuestions(
  pages: readonly PageExtraction[],
  lookup: PlaceLookup,
  synonyms: readonly UseSynonymGroup[],
): QuizQuestion[] {
  const canon = synonymCanon(synonyms);
  const all: Candidate[] = [];
  for (const page of pages) {
    if (page.pageType && SKIP_PAGE_TYPES.has(page.pageType)) continue;
    for (const mention of page.places)
      for (const u of mention.uses ?? [])
        for (const placeId of lookup.idsFor(page, mention.name))
          all.push({
            ...u,
            use: clean(u.use),
            placeId,
            place: mention.name,
            sourceUrl: page.sourceUrl,
          });
  }

  const atPlace = Map.groupBy(all, (c) => c.placeId);
  const placesOfUse = new Map<string, Set<string>>();
  for (const c of all) {
    const g = canon(c.use);
    placesOfUse.set(g, (placesOfUse.get(g) ?? new Set()).add(c.placeId));
  }
  const common = [...placesOfUse].filter(([, ps]) => ps.size >= COMMON).map(([use]) => use);

  const questions: QuizQuestion[] = [];
  for (const c of all) {
    const here = atPlace.get(c.placeId) ?? [];
    const usesHere = new Set(here.map((o) => canon(o.use)));
    const time = timePhrase(c);
    // "Döbelnmonumentet: monument" gives itself away.
    if (c.place.toLowerCase().includes(c.use)) continue;

    // No option inside another or the answer ("affär", "klädaffär"): each must be its own thing.
    const close = (a: string, b: string) => a.includes(b) || b.includes(a);
    const options: string[] = [];
    for (const u of seededOrder(`${c.placeId}${c.sourceUrl}${c.use}`, common, (u) => u)) {
      // `u` is already a group word; the answer is compared both as written and by its group.
      if (usesHere.has(u) || [c.use, canon(c.use), ...options].some((o) => close(o, u))) continue;
      options.push(u);
      if (options.length === 3) break;
    }
    if (options.length < 2) continue;
    questions.push(
      makeQuestion({
        kind: "what-was-here",
        placeId: c.placeId,
        prompt: time ? `Vad fanns vid ${c.place} ${time}?` : `Vad fanns förr vid ${c.place}?`,
        answer: c.use,
        options,
        sourceUrl: c.sourceUrl,
        difficulty: 1,
      }),
    );
  }
  return questions;
}
