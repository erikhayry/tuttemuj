import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  CHUNK_THRESHOLD_CHARS,
  EXTRACTION_VERSION,
  ExtractionTask,
  type FrontierEntry,
  isEnriched,
  LONG_PAGES_ONLY_SINCE_VERSION,
  NO_CONTENT_PAGE_TYPES,
  needsEnrichment,
  needsModelRedo,
  PageExtraction,
  PageExtractionDraft,
  safeDecode,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import type { PageCache } from "../cache.ts";
import type { Frontier } from "../frontier.ts";
import { parsePage } from "../parse.ts";
import { splitText } from "./chunk.ts";
import { readJson, writeJson } from "./json.ts";
import type { extractionPaths } from "./paths.ts";
import { loadReviewedKeys, reviewKey } from "./redo-guard.ts";

export type Paths = ReturnType<typeof extractionPaths>;

/**
 * A fetched page needs analysis if it has none, its content changed, a lower-tier model did it, or
 * the extraction version is old. "if-long": only if its text is cut into parts (see
 * `LONG_PAGES_ONLY_SINCE_VERSION`); `prepareBatch` checks that once it has the text.
 */
async function needsExtraction(
  entry: FrontierEntry,
  paths: Paths,
  reviewed: ReadonlySet<string>,
  onlyVersion?: number,
): Promise<boolean | "if-long"> {
  if (entry.status !== "fetched" || !entry.contentHash) return false;
  const existing = safeDecode(PageExtraction)(await readJson(paths.page(entry.url)));
  // `--version n`: redo exactly the pages saved with that extraction version, whatever else holds.
  if (onlyVersion !== undefined)
    return existing.success && existing.data.extractionVersion === onlyVersion;
  if (!existing.success || existing.data.contentHash !== entry.contentHash) return true;
  // Redone in full with a stronger model, whatever its type or version (see REDO_MODEL_FAMILIES),
  // unless an earlier redo lost too many facts and the page waits on the todo list.
  const onTodoList = reviewed.has(reviewKey(entry.url, entry.contentHash));
  if (needsModelRedo(existing.data)) return !onTodoList;
  // A long page whose redo in parts lost facts (#108) also waits on the todo list.
  if (onTodoList) return false;
  // An empty page or a menu is not worth redoing for a new version; only if its content changes.
  const { pageType } = existing.data;
  if (pageType !== undefined && NO_CONTENT_PAGE_TYPES.has(pageType)) return false;
  // Pages enriched with the current enrichment version are up to date.
  if (isEnriched(existing.data)) return false;
  const { extractionVersion } = existing.data;
  if (extractionVersion >= EXTRACTION_VERSION) return false;
  // A long page is redone in parts even if `/enrich-pages` could add the new fields (#109): the
  // parts find far more facts. A short one is left to `/enrich-pages` (`needsEnrichment`).
  if (extractionVersion >= LONG_PAGES_ONLY_SINCE_VERSION) return "if-long";
  // Pages from before the v1 fields are brought up to date by `/enrich-pages`, not redone in full.
  return !needsEnrichment(existing.data);
}

const decodeTask = Schema.decodeUnknownSync(ExtractionTask);

async function writeText(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

/**
 * Write the next batch of pages to analyse: plain-text files, batch.json and the draft JSON Schema.
 * A long page is split into parts (#108); `limit` counts pages, not parts. `maxParts` caps the
 * tasks (#146): a short page is one, a long page one per part. A page that does not fit is left for
 * the next run, except the first, which is taken whole so that it can't be stuck forever.
 */
export async function prepareBatch(opts: {
  frontier: Frontier;
  cache: PageCache;
  paths: Paths;
  limit: number;
  maxParts?: number;
  /** Only pages saved with this extraction version (redone in full, enriched or not). */
  onlyVersion?: number | undefined;
}): Promise<ExtractionTask[]> {
  const { frontier, cache, paths, limit, maxParts = Number.POSITIVE_INFINITY, onlyVersion } = opts;
  const tasks: ExtractionTask[] = [];
  const reviewed = await loadReviewedKeys(paths.review);
  for (const entry of frontier.byPriority("fetched")) {
    if (new Set(tasks.map((t) => t.sourceUrl)).size >= limit || tasks.length >= maxParts) break;
    const needs = await needsExtraction(entry, paths, reviewed, onlyVersion);
    if (!needs) continue;
    const html = await cache.read(entry.url);
    if (!html || !entry.contentHash) continue; // Cache missing (e.g. other machine); skip.
    // The text is never longer than the HTML, so short HTML needs no parsing to rule it out.
    if (needs === "if-long" && html.length <= CHUNK_THRESHOLD_CHARS) continue;
    const page = parsePage(html, entry.url);
    const parts = splitText(page.markedText);
    if (needs === "if-long" && parts.length === 1) continue;
    if (tasks.length > 0 && tasks.length + parts.length > maxParts) continue;
    const base = {
      sourceUrl: entry.url,
      title: page.title,
      contentHash: entry.contentHash,
      imageCount: page.images.length,
    };
    if (parts.length === 1) {
      const textPath = paths.text(entry.url);
      await writeText(textPath, `${page.title}\n\n${page.markedText}\n`);
      tasks.push(decodeTask({ ...base, textPath, draftPath: paths.draft(entry.url) }));
      continue;
    }
    // A long page: one task per part, each with the title and URL so it can be read alone.
    const of = parts.length;
    for (const [i, text] of parts.entries()) {
      const n = i + 1;
      const textPath = paths.partText(entry.url, n, of);
      await writeText(textPath, `${page.title}\n${entry.url}\nDel ${n} av ${of}\n\n${text}\n`);
      const draftPath = paths.partDraft(entry.url, n, of);
      tasks.push(decodeTask({ ...base, textPath, draftPath, part: { n, of } }));
    }
  }
  await writeJson(paths.batch, tasks);
  const { schema, definitions } = Schema.toJsonSchemaDocument(PageExtractionDraft);
  await writeJson(paths.schema, { ...schema, $defs: definitions });
  return tasks;
}
