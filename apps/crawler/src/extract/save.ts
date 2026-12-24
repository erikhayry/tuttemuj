import { rm } from "node:fs/promises";
import {
  EXTRACTION_VERSION,
  ExtractionTask,
  noContentPageType,
  PageExtraction,
  PageExtractionDraft,
  safeDecode,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import type { Gazetteer } from "../gazetteer/geocode.ts";
import { appendJsonl } from "../jsonl.ts";
import type { Paths } from "./extract.ts";
import { readJson, writeJson } from "./json.ts";
import { mergeDrafts } from "./merge.ts";
import { redoReview } from "./redo-guard.ts";
import { referenceErrors } from "./references.ts";

export type SaveResult = {
  saved: string[];
  missing: string[];
  invalid: Array<{ url: string; error: string }>;
};

/** `extract:save` also reports redos that lost too many facts (old page kept, page on the todo list). */
export type ExtractSaveResult = SaveResult & { flagged: string[] };

/** Read one task's draft: the decoded draft, or why it can't be used yet. */
async function loadDraft(
  task: ExtractionTask,
): Promise<PageExtractionDraft | { missing: true } | { error: string }> {
  let raw: unknown;
  try {
    raw = await readJson(task.draftPath);
  } catch (err) {
    return { error: `Invalid JSON: ${String(err)}` };
  }
  if (raw === undefined) return { missing: true };
  const draft = safeDecode(PageExtractionDraft)(raw);
  if (!draft.success) return { error: draft.message };
  if (draft.data.sourceUrl !== task.sourceUrl)
    return { error: `sourceUrl is ${draft.data.sourceUrl}` };
  return draft.data;
}

const partLabel = (task: ExtractionTask) => (task.part ? ` (part ${task.part.n})` : "");

/**
 * Validate drafts for the current batch, stamp bookkeeping fields, geocode and write them to
 * data/pages. A long page's parts (#108) are saved together, merged into one page, once every part
 * has a valid draft; the redo guard and reference checks run on the merged page.
 */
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
  // Map keeps insertion order, so pages are saved in batch order.
  const byPage = Map.groupBy(tasks, (t) => t.sourceUrl);

  for (const [url, pageTasks] of byPage) {
    const drafts: PageExtractionDraft[] = [];
    const errors: string[] = [];
    let missing = false;
    for (const task of pageTasks) {
      const d = await loadDraft(task);
      if ("missing" in d) missing = true;
      else if ("error" in d) errors.push(`${partLabel(task)}${d.error}`.trim());
      else drafts.push(d);
    }
    if (errors.length) {
      result.invalid.push({ url, error: errors.join("\n") });
      continue;
    }
    if (missing) {
      result.missing.push(url);
      continue;
    }
    const [task] = pageTasks as [ExtractionTask, ...ExtractionTask[]];
    const draft = mergeDrafts(drafts);
    // Names in relations and images must be on the page; the analyst fixes the draft otherwise.
    const refErrors = referenceErrors(
      { people: draft.people.map((p) => p.name), places: draft.places.map((p) => p.name) },
      draft,
      task.imageCount,
    );
    if (refErrors.length) {
      result.invalid.push({ url, error: refErrors.join("\n") });
      continue;
    }
    const removeDrafts = () => Promise.all(pageTasks.map((t) => rm(t.draftPath)));
    // Redo guard: keep the old page and note it for a person, so the night's run carries on.
    const existing = safeDecode(PageExtraction)(await readJson(paths.page(url)));
    const chunked = task.part !== undefined;
    const old = existing.success ? existing.data : undefined;
    const review = redoReview(old, draft, task.contentHash, now, chunked);
    if (review) {
      await appendJsonl(paths.review, review);
      await removeDrafts();
      result.flagged.push(url);
      continue;
    }
    // A page the analyst typed as content but with no facts and a "no content" summary is still
    // marked empty or menu, so a slip in the page type does not put it in search results.
    const pageType = noContentPageType(draft) ?? draft.pageType;
    const page = Schema.decodeUnknownSync(PageExtraction)({
      ...draft,
      pageType,
      contentHash: task.contentHash,
      extractionVersion: EXTRACTION_VERSION,
      extractedAt: now,
    });
    await writeJson(paths.page(url), opts.gazetteer?.geocodePage(page) ?? page);
    await removeDrafts();
    result.saved.push(url);
  }
  return result;
}
