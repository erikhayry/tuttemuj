import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  EXTRACTION_VERSION,
  ExtractionTask,
  type FrontierEntry,
  isEnriched,
  NO_CONTENT_PAGE_TYPES,
  needsEnrichment,
  needsModelRedo,
  noContentPageType,
  PageExtraction,
  PageExtractionDraft,
  safeDecode,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import type { PageCache } from "../cache.ts";
import type { Frontier } from "../frontier.ts";
import type { Gazetteer } from "../gazetteer/geocode.ts";
import { appendJsonl } from "../jsonl.ts";
import { parsePage } from "../parse.ts";
import { readJson, writeJson } from "./json.ts";
import type { extractionPaths } from "./paths.ts";
import { loadReviewedKeys, redoReview, reviewKey } from "./redo-guard.ts";
import { referenceErrors } from "./references.ts";

type Paths = ReturnType<typeof extractionPaths>;

/**
 * A fetched page needs analysis if it has none, its content changed, a lower-tier model did it, or
 * the extraction version is old.
 */
async function needsExtraction(
  entry: FrontierEntry,
  paths: Paths,
  reviewed: ReadonlySet<string>,
  onlyVersion?: number,
): Promise<boolean> {
  if (entry.status !== "fetched" || !entry.contentHash) return false;
  const existing = safeDecode(PageExtraction)(await readJson(paths.page(entry.url)));
  // `--version n`: redo exactly the pages saved with that extraction version, whatever else holds.
  if (onlyVersion !== undefined)
    return existing.success && existing.data.extractionVersion === onlyVersion;
  if (!existing.success || existing.data.contentHash !== entry.contentHash) return true;
  // Redone in full with a stronger model, whatever its type or version (see REDO_MODEL_FAMILIES),
  // unless an earlier redo lost too many facts and the page waits on the todo list.
  if (needsModelRedo(existing.data)) return !reviewed.has(reviewKey(entry.url, entry.contentHash));
  // An empty page or a menu is not worth redoing for a new version; only if its content changes.
  const { pageType } = existing.data;
  if (pageType !== undefined && NO_CONTENT_PAGE_TYPES.has(pageType)) return false;
  // Pages from before the v1 fields are brought up to date by `/enrich-pages` (done or waiting),
  // not redone in full. A version bump re-extracts only pages that are neither.
  if (isEnriched(existing.data) || needsEnrichment(existing.data)) return false;
  return existing.data.extractionVersion < EXTRACTION_VERSION;
}

/** Write the next batch of pages to analyse: plain-text files, batch.json and the draft JSON Schema. */
export async function prepareBatch(opts: {
  frontier: Frontier;
  cache: PageCache;
  paths: Paths;
  limit: number;
  /** Only pages saved with this extraction version (redone in full, enriched or not). */
  onlyVersion?: number | undefined;
}): Promise<ExtractionTask[]> {
  const { frontier, cache, paths, limit, onlyVersion } = opts;
  const tasks: ExtractionTask[] = [];
  const reviewed = await loadReviewedKeys(paths.review);
  for (const entry of frontier.byPriority("fetched")) {
    if (tasks.length >= limit) break;
    if (!(await needsExtraction(entry, paths, reviewed, onlyVersion))) continue;
    const html = await cache.read(entry.url);
    if (!html || !entry.contentHash) continue; // Cache missing (e.g. other machine); skip.
    const page = parsePage(html, entry.url);
    const textPath = paths.text(entry.url);
    await mkdir(dirname(textPath), { recursive: true });
    await writeFile(textPath, `${page.title}\n\n${page.markedText}\n`);
    tasks.push(
      Schema.decodeUnknownSync(ExtractionTask)({
        sourceUrl: entry.url,
        title: page.title,
        contentHash: entry.contentHash,
        textPath,
        draftPath: paths.draft(entry.url),
        imageCount: page.images.length,
      }),
    );
  }
  await writeJson(paths.batch, tasks);
  const { schema, definitions } = Schema.toJsonSchemaDocument(PageExtractionDraft);
  await writeJson(paths.schema, { ...schema, $defs: definitions });
  return tasks;
}

export type SaveResult = {
  saved: string[];
  missing: string[];
  invalid: Array<{ url: string; error: string }>;
};

/** `extract:save` also reports redos that lost too many facts (old page kept, page on the todo list). */
export type ExtractSaveResult = SaveResult & { flagged: string[] };

/** Validate drafts for the current batch, stamp bookkeeping fields, geocode and write them to data/pages. */
export async function saveDrafts(opts: {
  paths: Paths;
  now?: Date;
  /** When given, places get coordinates from the gazetteer. */
  gazetteer?: Gazetteer;
}): Promise<ExtractSaveResult> {
  const { paths } = opts;
  const now = (opts.now ?? new Date()).toISOString();
  const tasks = Schema.decodeUnknownSync(Schema.Array(ExtractionTask))(
    (await readJson(paths.batch)) ?? [],
  );
  const result: ExtractSaveResult = { saved: [], flagged: [], missing: [], invalid: [] };

  for (const task of tasks) {
    let raw: unknown;
    try {
      raw = await readJson(task.draftPath);
    } catch (err) {
      result.invalid.push({ url: task.sourceUrl, error: `Invalid JSON: ${String(err)}` });
      continue;
    }
    if (raw === undefined) {
      result.missing.push(task.sourceUrl);
      continue;
    }
    const draft = safeDecode(PageExtractionDraft)(raw);
    if (!draft.success) {
      result.invalid.push({ url: task.sourceUrl, error: draft.message });
      continue;
    }
    if (draft.data.sourceUrl !== task.sourceUrl) {
      result.invalid.push({ url: task.sourceUrl, error: `sourceUrl is ${draft.data.sourceUrl}` });
      continue;
    }
    // Names in relations and images must be on the page; the analyst fixes the draft otherwise.
    const errors = referenceErrors(
      {
        people: draft.data.people.map((p) => p.name),
        places: draft.data.places.map((p) => p.name),
      },
      draft.data,
      task.imageCount,
    );
    if (errors.length) {
      result.invalid.push({ url: task.sourceUrl, error: errors.join("\n") });
      continue;
    }
    // Redo guard: keep the old page and note it for a person, so the night's run carries on.
    const existing = safeDecode(PageExtraction)(await readJson(paths.page(task.sourceUrl)));
    const review = redoReview(
      existing.success ? existing.data : undefined,
      draft.data,
      task.contentHash,
      now,
    );
    if (review) {
      await appendJsonl(paths.review, review);
      await rm(task.draftPath);
      result.flagged.push(task.sourceUrl);
      continue;
    }
    // A page the analyst typed as content but with no facts and a "no content" summary is still
    // marked empty or menu, so a slip in the page type does not put it in search results.
    const pageType = noContentPageType(draft.data) ?? draft.data.pageType;
    const page = Schema.decodeUnknownSync(PageExtraction)({
      ...draft.data,
      pageType,
      contentHash: task.contentHash,
      extractionVersion: EXTRACTION_VERSION,
      extractedAt: now,
    });
    await writeJson(paths.page(task.sourceUrl), opts.gazetteer?.geocodePage(page) ?? page);
    await rm(task.draftPath);
    result.saved.push(task.sourceUrl);
  }
  return result;
}
