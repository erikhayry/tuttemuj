import { setTimeout as sleep } from "node:timers/promises";
import type { CrawlRun, FrontierEntry, SourceUrl } from "@tuttemuj/schema";
import { applyFetched } from "./apply.ts";
import type { PageCache } from "./cache.ts";
import type { Config } from "./config.ts";
import { type FetchOptions, fetchPage } from "./fetcher.ts";
import type { Frontier } from "./frontier.ts";
import { refreshBatch, runRefresh } from "./refresh.ts";
import { normalizeUrl } from "./url.ts";

export type CrawlDeps = {
  config: Config;
  frontier: Frontier;
  cache: PageCache;
  fetch?: FetchOptions["fetch"];
  sleep?: (ms: number) => Promise<unknown>;
  now?: () => Date;
  log?: (msg: string) => void;
};

/** Fetch up to CRAWL_LIMIT pending URLs, one at a time with a pause in between.
 *  The entry page (ENTRY_URL, where new content is posted) is re-fetched first, every run.
 *  What is left of CRAWL_LIMIT (at most REFRESH_LIMIT) re-checks fetched pages for changes. */
export async function runCrawl(deps: CrawlDeps): Promise<CrawlRun> {
  const { config, frontier, cache } = deps;
  const wait = deps.sleep ?? sleep;
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? console.log;

  const startedAt = now().toISOString();
  const run = { attempted: 0, fetched: 0, gone: 0, failed: 0, discovered: 0 };

  // Re-fetch the entry page so links to newly posted pages join the frontier before the batch is picked.
  const entryUrl = normalizeUrl(config.ENTRY_URL);
  let requested = false;
  if (entryUrl) {
    requested = true;
    run.discovered += await refreshEntry(deps, entryUrl, now, log);
    await frontier.save();
  }

  const batch = frontier.next(config.CRAWL_LIMIT);

  for (const [i, entry] of batch.entries()) {
    if (i > 0 || requested) await wait(config.CRAWL_DELAY_MS);
    run.attempted++;

    const result = await fetchPage(entry.url, {
      userAgent: config.USER_AGENT,
      timeoutMs: config.CRAWL_TIMEOUT_MS,
      ...(deps.fetch ? { fetch: deps.fetch } : {}),
    });
    const base: FrontierEntry = {
      ...entry,
      attempts: entry.attempts + 1,
      lastAttemptAt: now().toISOString(),
    };

    if (result.kind === "ok") {
      const applied = await applyFetched(frontier, cache, base, result, now);
      run.discovered += applied.added;
      run.fetched++;
      log(`✓ ${entry.url} (+${applied.links} links, ${applied.images} images)`);
    } else if (result.kind === "gone") {
      frontier.update({ ...base, status: "gone", httpStatus: result.status });
      run.gone++;
      log(`∅ ${entry.url} gone`);
    } else if (result.kind === "error") {
      const giveUp = base.attempts >= config.CRAWL_MAX_ATTEMPTS;
      frontier.update({
        ...base,
        status: giveUp ? "failed" : "pending",
        error: result.error,
        ...(result.status ? { httpStatus: result.status } : {}),
      });
      run.failed++;
      log(`✗ ${entry.url} ${result.error}${giveUp ? " (giving up)" : ""}`);
    }
    // Persist after every page so an interrupted run loses nothing.
    await frontier.save();
  }

  // Refresh: re-check fetched pages with what is left of CRAWL_LIMIT, oldest check first.
  const refreshLimit = Math.min(config.REFRESH_LIMIT, config.CRAWL_LIMIT - batch.length);
  const done = new Set<SourceUrl>(batch.map((e) => e.url));
  if (entryUrl) done.add(entryUrl);
  const toCheck = refreshBatch(frontier.byPriority("fetched"), refreshLimit, done);
  const refresh = await runRefresh({ ...deps, wait, now, log }, toCheck);
  if (refresh.checked > 0) log(`Refresh: ${refresh.checked} checked, ${refresh.changed} changed.`);

  return {
    startedAt,
    finishedAt: now().toISOString(),
    ...run,
    gone: run.gone + refresh.gone,
    failed: run.failed + refresh.failed,
    pendingAfter: frontier.pendingCount(),
    checked: refresh.checked,
    changed: refresh.changed,
  };
}

/** Fetch the entry page and add links to pages we do not know yet. Returns how many were added. */
async function refreshEntry(
  deps: CrawlDeps,
  url: SourceUrl,
  now: () => Date,
  log: (msg: string) => void,
): Promise<number> {
  const { config, frontier, cache } = deps;
  const result = await fetchPage(url, {
    userAgent: config.USER_AGENT,
    timeoutMs: config.CRAWL_TIMEOUT_MS,
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  });
  if (result.kind !== "ok") {
    // Not fatal: the batch of pending pages is still crawled.
    log(`✗ entry page ${url} ${result.kind === "error" ? result.error : result.kind}`);
    return 0;
  }

  frontier.add(url, undefined, now());
  const known = frontier.get(url);
  if (!known) return 0;
  const applied = await applyFetched(
    frontier,
    cache,
    { ...known, attempts: known.attempts + 1, lastAttemptAt: now().toISOString() },
    result,
    now,
  );
  log(`⟳ entry page ${url} (${applied.added} new of ${applied.links} links)`);
  return applied.added;
}
