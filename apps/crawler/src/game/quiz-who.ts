/** "Vem"-questions: who lived at, owned, built … a located place, in stated years. */
import {
  normalizeName,
  type PageExtraction,
  type PersonPlaceRelationKind,
  type QuizQuestion,
} from "@tuttemuj/schema";
import type { IsDisputed } from "./disputed.ts";
import { makeQuestion, midYear, SKIP_PAGE_TYPES, type Span, timePhrase } from "./quiz-common.ts";
import { type PlaceLookup, seededOrder } from "./shared.ts";

/** Our prompt per relation kind. Places that are named take the name; the rest say "här". */
const PROMPTS: Record<PersonPlaceRelationKind, (place: string, time: string) => string> = {
  owned: (p, t) => `Vem ägde ${p} ${t}?`,
  built: (p, t) => `Vem byggde ${p} ${t}?`,
  ran: (p, t) => `Vem drev ${p} ${t}?`,
  lived: (p, t) => `${p}: vem bodde här ${t}?`,
  worked: (p, t) => `${p}: vem arbetade här ${t}?`,
  born: (p, t) => `${p}: vem föddes här ${t}?`,
  died: (p, t) => `${p}: vem dog här ${t}?`,
};

/**
 * "Vem byggde/ägde/drev X?" only reads right when X is a thing you can build, own or run: a
 * relation "built" at a lake means something was built there. Other kinds ask only the "här" kinds.
 */
const OBJECT_KINDS: Partial<Record<PersonPlaceRelationKind, ReadonlySet<string>>> = {
  owned: new Set(["building", "farm", "landmark", "island"]),
  built: new Set(["building", "landmark"]),
  ran: new Set(["building", "farm"]),
};

type Candidate = Span & {
  placeId: string;
  place: string;
  person: string;
  relation: PersonPlaceRelationKind;
  sourceUrl: string;
};

/** Wrong options from the era window (± years) of the answer first, then from any year. */
const ERA = 60;

/**
 * One question per relation with years at a located place. Several people may have worked at a
 * place in the same years, so the question is "which of these", and it stays unambiguous because no
 * wrong option is ever tied to this place (in any relation, on any page). Wrong options are people
 * with the same relation to other places, from the same era when possible.
 */
export function whoQuestions(
  pages: readonly PageExtraction[],
  lookup: PlaceLookup,
  isDisputed: IsDisputed,
): QuizQuestion[] {
  const all: Candidate[] = [];
  for (const page of pages) {
    if (page.pageType && SKIP_PAGE_TYPES.has(page.pageType)) continue;
    // `place` is the name as the page writes it ("Juthbacka"), not the lowercase entity name.
    for (const rel of page.relations ?? [])
      for (const placeId of lookup.idsFor(page, rel.place))
        all.push({ ...rel, placeId, sourceUrl: page.sourceUrl });
  }

  // Grouped once, so each question looks only at its own place and relation kind.
  const atPlace = Map.groupBy(all, (c) => c.placeId);
  const ofKind = Map.groupBy(all, (c) => c.relation);

  const questions: QuizQuestion[] = [];
  for (const c of all) {
    // Birth and death happen in one year: "år 1850", never a span.
    const once = c.relation === "born" || c.relation === "died";
    const time = once ? timePhrase({ startYear: c.startYear ?? c.endYear }) : timePhrase(c);
    if (once && c.startYear !== undefined && c.endYear !== undefined && c.startYear !== c.endYear)
      continue;
    if (!time) continue;
    // A birth or death is an event too, and the prompt states its year.
    const onceYear = c.startYear ?? c.endYear;
    if (once && onceYear !== undefined) {
      const title = `${c.person} ${c.relation === "born" ? "föds" : "dör"}`;
      if (isDisputed({ title, year: onceYear, sourceUrl: c.sourceUrl, placeIds: [c.placeId] }))
        continue;
    }
    const kinds = OBJECT_KINDS[c.relation];
    if (kinds && !kinds.has(lookup.located.get(c.placeId)?.kind ?? "")) continue;
    const here = atPlace.get(c.placeId) ?? [];
    const tiedHere = new Set(here.map((o) => normalizeName(o.person)));
    const year = midYear(c) ?? 0;
    const others = (ofKind.get(c.relation) ?? []).filter(
      (o) => o.placeId !== c.placeId && !tiedHere.has(normalizeName(o.person)),
    );
    const near = others.filter((o) => Math.abs((midYear(o) ?? Infinity) - year) <= ERA);
    const seed = `${c.placeId}${c.sourceUrl}${c.person}`;
    const options: string[] = [];
    // One option per surname: "Fredrik Sundwall" and "Fredrik Vilhelm Sundwall" may be one man.
    const surname = (name: string) => normalizeName(name).split(" ").at(-1) ?? "";
    const used = new Set([surname(c.person)]);
    // A full name is answered with full names, so a lone surname does not stand out.
    const full = c.person.includes(" ");
    for (const o of [
      ...seededOrder(seed, near, (o) => o.person),
      ...seededOrder(seed, others, (o) => o.person),
    ]) {
      if (used.has(surname(o.person)) || (full && !o.person.includes(" "))) continue;
      used.add(surname(o.person));
      options.push(o.person);
      if (options.length === 3) break;
    }
    if (options.length < 2) continue;
    questions.push(
      makeQuestion({
        kind: "who",
        placeId: c.placeId,
        prompt: PROMPTS[c.relation](c.place, time),
        answer: c.person,
        options,
        sourceUrl: c.sourceUrl,
        difficulty: 2,
      }),
    );
  }
  return questions;
}
