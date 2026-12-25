import {
  ExtractReview,
  factCount,
  isSuspiciousRedo,
  needsModelRedo,
  type PageExtraction,
  type PageExtractionDraft,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { readJsonl } from "../jsonl.ts";

/**
 * The redo guard: when a lower-tier page is redone and the new draft has far fewer facts than the
 * old page, the old page is kept and the page goes on a todo list (data/extract-review.jsonl) for a
 * person, instead of stopping the run. See `isSuspiciousRedo` in packages/schema.
 */

/** "url hash" keys of pages on the todo list, so `extract:next` does not redo them again. */
export async function loadReviewedKeys(path: string): Promise<Set<string>> {
  const rows = await readJsonl(path, ExtractReview);
  return new Set(rows.map((r) => reviewKey(r.sourceUrl, r.contentHash)));
}

export const reviewKey = (url: string, contentHash: string): string => `${url} ${contentHash}`;

/**
 * The todo row when this draft would replace a page of the same content with far fewer facts;
 * otherwise undefined and the draft is saved as usual. Checked for lower-tier pages redone with a
 * stronger model, and for long pages redone in parts (`chunked`, #108): a merged page with more
 * facts passes, one that lost too many is set aside like any other redo.
 */
export function redoReview(
  existing: PageExtraction | undefined,
  draft: PageExtractionDraft,
  contentHash: string,
  now: string,
  chunked = false,
): ExtractReview | undefined {
  if (!existing || existing.contentHash !== contentHash) return;
  if (!chunked && !needsModelRedo(existing)) return;
  const oldFacts = factCount(existing);
  const newFacts = factCount(draft);
  if (!isSuspiciousRedo(oldFacts, newFacts)) return;
  return Schema.decodeUnknownSync(ExtractReview)({
    sourceUrl: draft.sourceUrl,
    reason: "redo-lost-facts",
    oldModel: existing.model,
    newModel: draft.model,
    oldFacts,
    newFacts,
    contentHash,
    flaggedAt: now,
  });
}
