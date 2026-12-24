import { Schema } from "effect";
import { BuildingYearFields, builtBeforeDemolished } from "./building-years.ts";
import { ArrayWithDefault } from "./defaults.ts";
import {
  ENRICH_VERSION,
  ENRICHABLE_FROM_VERSION,
  EXTRACTION_VERSION,
  ImageFact,
  type PageExtraction,
  PageType,
  PersonPlaceRelation,
  PlaceUse,
} from "./entities.ts";
import { isRedoModel, needsModelRedo } from "./extraction-model.ts";
import { NO_CONTENT_PAGE_TYPES } from "./no-content.ts";
import { SourceUrl } from "./source.ts";

/**
 * What the analyst adds to one place that is already on the page. `name` must be exactly a name in
 * the page's `places`; the places themselves are never added or changed here.
 */
export const PlaceEnrichmentDraft = Schema.Struct({
  name: Schema.NonEmptyString,
  uses: Schema.optionalKey(Schema.Array(PlaceUse)),
  nameOrigin: Schema.optionalKey(Schema.NonEmptyString),
  ...BuildingYearFields,
}).check(builtBeforeDemolished);
export type PlaceEnrichmentDraft = typeof PlaceEnrichmentDraft.Type;

/**
 * What `/enrich-pages` writes for one page: only the v1 fields (#53), never the old ones. The
 * bookkeeping (`enrichments` stamp) is added by `enrich:save`, like `extract:save` does for pages.
 */
export const PageEnrichmentDraft = Schema.Struct({
  sourceUrl: SourceUrl,
  model: Schema.String,
  /** Always decided. */
  pageType: PageType,
  /** Person and place names must match the page's `people` and `places`. `[]` when none. */
  relations: ArrayWithDefault(PersonPlaceRelation),
  /** Only images the page says something about. Numbers are the `[bild n]` markers. */
  images: ArrayWithDefault(ImageFact),
  /** Only places that have a use, a name origin or a built/demolished year. */
  places: ArrayWithDefault(PlaceEnrichmentDraft),
});
export type PageEnrichmentDraft = typeof PageEnrichmentDraft.Type;

/** One page handed out for enrichment (.cache/enrich/batch.json). */
export const EnrichmentTask = Schema.Struct({
  sourceUrl: SourceUrl,
  title: Schema.String,
  contentHash: Schema.String,
  textPath: Schema.String,
  draftPath: Schema.String,
  /** How many `[bild n]` markers the text has, so `enrich:save` can check image numbers. */
  imageCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});
export type EnrichmentTask = typeof EnrichmentTask.Type;

/**
 * Has `/enrich-pages` run on this page with the current (or a newer) version, by a model that is not
 * in `REDO_MODEL_FAMILIES`? A lower-tier enrichment counts as not done, so it is redone.
 */
export const isEnriched = (page: Pick<PageExtraction, "enrichments">): boolean =>
  page.enrichments?.some(
    (e) => e.skill === "enrich-pages" && e.version >= ENRICH_VERSION && !isRedoModel(e.model),
  ) ?? false;

/**
 * Should `/enrich-pages` do this page? Yes when it has no v1 fields yet (no `pageType`: it was
 * extracted before v1) or an older enrichment. A page with a `pageType` and no stamp came from a
 * full v1-aware extraction and already has everything. Empty pages and menus have nothing to add.
 * A page that `/extract-pages` will redo with a stronger model (`needsModelRedo`) is left to it.
 * A full extraction older than `EXTRACTION_VERSION` but not older than `ENRICHABLE_FROM_VERSION`
 * only lacks fields that can be added on (e.g. `built`/`demolished`), so it is enriched too.
 */
export const needsEnrichment = (
  page: Pick<PageExtraction, "pageType" | "enrichments" | "model" | "extractionVersion">,
): boolean => {
  if (needsModelRedo(page)) return false;
  if (page.pageType !== undefined && NO_CONTENT_PAGE_TYPES.has(page.pageType)) return false;
  if (isEnriched(page)) return false;
  if (page.pageType === undefined || (page.enrichments?.length ?? 0) > 0) return true;
  return (
    page.extractionVersion >= ENRICHABLE_FROM_VERSION && page.extractionVersion < EXTRACTION_VERSION
  );
};
