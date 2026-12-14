import type { PageExtraction } from "./entities.ts";

/**
 * Model families whose page analyses are redone with a stronger model. Matched on the family name,
 * so every version (e.g. `claude-haiku-5-5`, `claude-sonnet-5-5`) counts. Empty the list to stop
 * the redo. Opus does the redo: the nightly job runs the skills with `--model claude-opus-5-5`.
 */
export const REDO_MODEL_FAMILIES: readonly string[] = ["haiku", "sonnet"];

const isRedoModel = (model: string): boolean =>
  REDO_MODEL_FAMILIES.some((family) => model.includes(family));

/**
 * Should `/extract-pages` redo this page because a lower-tier model did it? Yes when the
 * extraction, or any add-on pass on it (`enrichments`), was done by a model in
 * `REDO_MODEL_FAMILIES`. Empty pages and menus count too: a weaker model may have misjudged them.
 */
export const needsModelRedo = (page: Pick<PageExtraction, "model" | "enrichments">): boolean =>
  isRedoModel(page.model) || (page.enrichments ?? []).some((e) => isRedoModel(e.model));
