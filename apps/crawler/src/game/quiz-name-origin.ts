/** "Varför heter X så?"-questions from the name origins the analyst wrote (`PlaceMention.nameOrigin`). */
import { normalizeName, type PageExtraction, type QuizQuestion } from "@tuttemuj/schema";
import { makeQuestion, SKIP_PAGE_TYPES } from "./quiz-common.ts";
import { type PlaceLookup, seededOrder } from "./shared.ts";

type Candidate = { placeId: string; place: string; origin: string; sourceUrl: string };

/** Words of 5+ letters, lowercase: what a name and an origin can share. */
const words = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 5);

/**
 * True when the origin names the place's own stem: "Topeliusparken" and "… burit Topelius namn".
 * Such a question is easy (the right option repeats the name), and such a wrong option would look right.
 */
const sharesStem = (place: string, origin: string): boolean => {
  const nameWords = words(place);
  return words(origin).some((w) => nameWords.some((n) => n.startsWith(w)));
};

/**
 * One question per place and name as the page writes it (first page by URL wins). The origin is our
 * own sentence (extract skill), so it can be shown. Wrong options are other places' origins, same
 * place kind first (a street gets street origins), never one that names this place's stem or its own.
 */
export function nameOriginQuestions(
  pages: readonly PageExtraction[],
  lookup: PlaceLookup,
): QuizQuestion[] {
  const byKey = new Map<string, Candidate>();
  for (const page of [...pages].sort((a, b) => a.sourceUrl.localeCompare(b.sourceUrl))) {
    if (page.pageType && SKIP_PAGE_TYPES.has(page.pageType)) continue;
    for (const mention of page.places) {
      if (!mention.nameOrigin) continue;
      for (const placeId of lookup.idsFor(page, mention.name)) {
        const key = `${placeId}\n${normalizeName(mention.name)}`;
        if (byKey.has(key)) continue;
        byKey.set(key, {
          placeId,
          place: mention.name,
          origin: mention.nameOrigin.trim(),
          sourceUrl: page.sourceUrl,
        });
      }
    }
  }
  const all = [...byKey.values()];
  const kindOf = (id: string) => lookup.located.get(id)?.kind;

  const questions: QuizQuestion[] = [];
  for (const c of all) {
    // A wrong option that names its own place ("… fick namnet Topeliusgymnasiet") is plainly wrong.
    const others = all.filter(
      (o) =>
        o.placeId !== c.placeId && !sharesStem(c.place, o.origin) && !sharesStem(o.place, o.origin),
    );
    const sameKind = others.filter((o) => kindOf(o.placeId) === kindOf(c.placeId));
    const otherKinds = others.filter((o) => kindOf(o.placeId) !== kindOf(c.placeId));
    const seed = `${c.placeId}${c.sourceUrl}${c.place}`;
    const options: string[] = [];
    const used = new Set([normalizeName(c.origin)]);
    const usedPlaces = new Set<string>();
    // Same kind first (each list in its own seeded order), then any kind; one option per place.
    for (const o of [
      ...seededOrder(seed, sameKind, (x) => x.origin),
      ...seededOrder(seed, otherKinds, (x) => x.origin),
    ]) {
      if (used.has(normalizeName(o.origin)) || usedPlaces.has(o.placeId)) continue;
      used.add(normalizeName(o.origin));
      usedPlaces.add(o.placeId);
      options.push(o.origin);
      if (options.length === 3) break;
    }
    if (options.length < 2) continue;
    questions.push(
      makeQuestion({
        kind: "name-origin",
        placeId: c.placeId,
        prompt: `Varför heter ${c.place} så?`,
        answer: c.origin,
        options,
        sourceUrl: c.sourceUrl,
        difficulty: sharesStem(c.place, c.origin) ? 1 : 2,
      }),
    );
  }
  return questions;
}
