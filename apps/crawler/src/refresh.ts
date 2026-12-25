import type { FrontierEntry, SourceUrl } from "@tuttemuj/schema";
import { applyFetched } from "./apply.ts";
import type { CrawlDeps } from "./crawl.ts";
import { fetchPage } from "./fetcher.ts";
import { isCrawlable } from "./url.ts";

/** A second miss counts only on a later night: at least this long after the first one. */
export const GONE_AFTER_MS = 12 * 60 * 60 * 1000;

export type RefreshCounts = { checked: number; changed: number; gone: number; failed: number };

/** Fetched pages to re-check, oldest check first. Pages handled earlier in this run are skipped. */
export function refreshBatch(
  entries: FrontierEntry[],
  limit: number,
  skip: Set<SourceUrl>,
): FrontierEntry[] {
  const lastCheck = (e: FrontierEntry) => e.lastCheckedAt ?? e.lastAttemptAt ?? "";
  return entries
    .filter((e) => !skip.has(e.url) && isCrawlable(e.url))
    .sort((a, b) => lastCheck(a).localeCompare(lastCheck(b)) || a.url.localeCompare(b.url))
    .slice(0, limit);
}

/**
 * Re-check fetched pages with If-Modified-Since, one at a time with the crawl delay before each.
 * Unlike the normal crawl, a refresh never turns a fetched page into `pending` or `failed`:
 * an error leaves it as it is, to be tried again on a later night.
 */
export async function runRefresh(
  deps: CrawlDeps & { wait: (ms: number) => Promise<unknown>; now: () => Date },
  batch: FrontierEntry[],
): Promise<RefreshCounts> {
  const { config, frontier, cache, wait, now } = deps;
  const log = deps.log ?? console.log;
  const counts: RefreshCounts = { checked: 0, changed: 0, gone: 0, failed: 0 };

  for (const entry of batch) {
    await wait(config.CRAWL_DELAY_MS);
    counts.checked++;
    const result = await fetchPage(entry.url, {
      userAgent: config.USER_AGENT,
      timeoutMs: config.CRAWL_TIMEOUT_MS,
      ...(entry.lastModified ? { ifModifiedSince: entry.lastModified } : {}),
      ...(deps.fetch ? { fetch: deps.fetch } : {}),
    });
    const at = now().toISOString();
    // On a miss or an error the last real check stays the sort key (lastAttemptAt is overwritten below).
    const lastCheck = entry.lastCheckedAt ?? entry.lastAttemptAt;
    const keepCheck = lastCheck ? { lastCheckedAt: lastCheck } : {};

    if (result.kind === "unchanged") {
      // 304: nothing to download or hash. Only note when we checked.
      const { error: _error, missingSince: _missing, ...rest } = entry;
      frontier.update({ ...rest, lastAttemptAt: at, lastCheckedAt: at, httpStatus: result.status });
      log(`= ${entry.url} unchanged`);
    } else if (result.kind === "ok") {
      const applied = await applyFetched(
        frontier,
        cache,
        { ...entry, lastAttemptAt: at },
        result,
        now,
      );
      if (applied.changed) counts.changed++;
      log(`${applied.changed ? "Δ" : "="} ${entry.url} (+${applied.added} new links)`);
    } else if (result.kind === "gone") {
      const first = entry.missingSince;
      const secondNight = first && now().getTime() - Date.parse(first) >= GONE_AFTER_MS;
      if (secondNight) {
        frontier.update({ ...entry, status: "gone", httpStatus: result.status, lastAttemptAt: at });
        counts.gone++;
        log(`∅ ${entry.url} gone (missing since ${first})`);
      } else {
        // First miss (or a second one the same night): keep the page and its facts for now.
        // lastCheckedAt stays, so the page is first in line again next night.
        frontier.update({ ...entry, ...keepCheck, missingSince: first ?? at, lastAttemptAt: at });
        log(`? ${entry.url} missing, checked again next night`);
      }
    } else {
      // Network or server error: status, hash and lastCheckedAt stay, so it is first in line next run.
      frontier.update({ ...entry, ...keepCheck, lastAttemptAt: at, error: result.error });
      counts.failed++;
      log(`✗ ${entry.url} ${result.error} (kept as fetched)`);
    }
    await frontier.save();
  }
  return counts;
}
