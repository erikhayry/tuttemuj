/** Pieces shared by the quiz builders: candidates, time phrases, overlap and dedupe. */
import { normalizeName, type QuizKind, type QuizQuestion } from "@tuttemuj/schema";
import { stableId } from "./shared.ts";

/** Pages with no content of their own give no questions. */
export const SKIP_PAGE_TYPES = new Set(["empty", "menu"]);

export type Span = {
  readonly startYear?: number | undefined;
  readonly endYear?: number | undefined;
};

/** Our Swedish time phrase for a span: "år 1890", "1890–1910", "från 1890", "fram till 1910". */
export const timePhrase = ({ startYear: s, endYear: e }: Span): string | undefined => {
  if (s !== undefined && e !== undefined) return s === e ? `år ${s}` : `${s}–${e}`;
  if (s !== undefined) return `från ${s}`;
  if (e !== undefined) return `fram till ${e}`;
  return undefined;
};

/** A middle year of a span, to find wrong options from the same era. */
export const midYear = ({ startYear: s, endYear: e }: Span): number | undefined =>
  s !== undefined && e !== undefined ? Math.round((s + e) / 2) : (s ?? e);

export const makeQuestion = (q: {
  kind: QuizKind;
  placeId: string;
  prompt: string;
  answer: string;
  options: readonly string[];
  sourceUrl: string;
  difficulty: 1 | 2 | 3;
}): QuizQuestion => ({
  id: stableId(q.kind, q.placeId, q.sourceUrl, q.answer),
  ...q,
});

/**
 * One question per id and per (kind, place, prompt, answer): the same fact on two pages is asked
 * once, with the first page by URL as its source. Sorted by place, kind and id.
 */
export const dedupeQuestions = (questions: readonly QuizQuestion[]): QuizQuestion[] => {
  const seen = new Set<string>();
  const out: QuizQuestion[] = [];
  const bySource = [...questions].sort((a, b) => a.sourceUrl.localeCompare(b.sourceUrl));
  for (const q of bySource) {
    const factKey = [q.kind, q.placeId, q.prompt, normalizeName(q.answer)].join("\n");
    if (seen.has(q.id) || seen.has(factKey)) continue;
    seen.add(q.id).add(factKey);
    out.push(q);
  }
  return out.sort(
    (a, b) =>
      a.placeId.localeCompare(b.placeId) ||
      a.kind.localeCompare(b.kind) ||
      a.id.localeCompare(b.id),
  );
};
