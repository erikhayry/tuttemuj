import { Schema } from "effect";
import type { PageExtraction } from "./entities.ts";
import { IsoDateTime, SourceUrl } from "./source.ts";

/**
 * Model families whose page extractions are redone with a stronger model. Matched on the family
 * name, so every version (e.g. `claude-haiku-5-5`, `claude-sonnet-5-5`) counts. Empty the list to
 * stop the redo. Opus does the redo: the nightly job runs the skills with `--model claude-opus-5-5`.
 */
export const REDO_MODEL_FAMILIES: readonly string[] = ["haiku", "sonnet"];

export const isRedoModel = (model: string): boolean =>
  REDO_MODEL_FAMILIES.some((family) => model.includes(family));

/**
 * Should `/extract-pages` redo this page because a lower-tier model extracted it? Empty pages and
 * menus count too: a weaker model may have misjudged them. A page that a strong model extracted but
 * a lower-tier model enriched is only enriched again (`needsEnrichment`): redoing a good extraction
 * in full can lose facts (2026-12-15: long list pages lost most of their events).
 */
export const needsModelRedo = (page: Pick<PageExtraction, "model">): boolean =>
  isRedoModel(page.model);

/**
 * Long pages are analysed in parts (#108): text over `CHUNK_THRESHOLD_CHARS` is cut into parts of
 * about `CHUNK_SIZE_CHARS`, each starting `CHUNK_OVERLAP_CHARS` before the previous part ended.
 */
export const CHUNK_THRESHOLD_CHARS = 30_000;
export const CHUNK_SIZE_CHARS = 20_000;
export const CHUNK_OVERLAP_CHARS = 1_000;

/**
 * Pages saved with this extraction version or later are redone for a version bump only when their
 * text is long enough to be cut into parts: version 3/4 changed how long pages are analysed, and
 * the other change in 4 (`built`/`demolished`) is added to short pages by `/enrich-pages`.
 */
export const LONG_PAGES_ONLY_SINCE_VERSION = 2;

/** People, places, events and relations on a page: what the redo guard compares. */
export const factCount = (
  page: Pick<PageExtraction, "people" | "places" | "events"> & {
    readonly relations?: ReadonlyArray<unknown> | undefined;
  },
): number =>
  page.people.length + page.places.length + page.events.length + (page.relations?.length ?? 0);

/**
 * A redo is set aside for review when it has fewer than this share of the old page's facts, on a
 * page with at least `REDO_GUARD_MIN_FACTS` facts. The old page is kept as it is.
 */
export const REDO_GUARD_MIN_SHARE = 0.5;
export const REDO_GUARD_MIN_FACTS = 10;

export const isSuspiciousRedo = (oldFacts: number, newFacts: number): boolean =>
  oldFacts >= REDO_GUARD_MIN_FACTS && newFacts < oldFacts * REDO_GUARD_MIN_SHARE;

/**
 * One page whose redo lost too many facts (data/extract-review.jsonl): a todo for a person. The old
 * page was kept, and `extract:next` does not redo the page again while its content is unchanged.
 */
export const ExtractReview = Schema.Struct({
  sourceUrl: SourceUrl,
  // `Literal` allows exactly this one string (like Zod's `z.literal`); more reasons can be added.
  reason: Schema.Literal("redo-lost-facts"),
  /** The model of the page that was kept, and the one whose redo was set aside. */
  oldModel: Schema.String,
  newModel: Schema.String,
  oldFacts: Schema.Int,
  newFacts: Schema.Int,
  contentHash: Schema.String,
  flaggedAt: IsoDateTime,
});
export type ExtractReview = typeof ExtractReview.Type;
