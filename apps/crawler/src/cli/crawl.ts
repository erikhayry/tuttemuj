import { join } from "node:path";
import { PageCache } from "../cache.ts";
import { loadConfig } from "../config.ts";
import { runCrawl } from "../crawl.ts";
import { Frontier } from "../frontier.ts";
import { appendJsonl } from "../jsonl.ts";
import { withSiteLock } from "../site-lock.ts";

const config = loadConfig();
const frontier = await Frontier.load(join(config.DATA_DIR, "frontier.jsonl"));
if (frontier.count() === 0) {
  console.error("Frontier is empty. Run `pnpm --filter @tuttemuj/crawler seed` first.");
  process.exit(1);
}

// One fetcher per machine (#285): waits up to SITE_LOCK_WAIT_S for an image run, else exits 75.
const run = await withSiteLock(config, "crawl", () =>
  runCrawl({ config, frontier, cache: new PageCache(config.CACHE_DIR) }),
);
await appendJsonl(join(config.DATA_DIR, "runs.jsonl"), run);
console.log(
  `Done: ${run.fetched} fetched, ${run.gone} gone, ${run.failed} failed, ` +
    `${run.discovered} new URLs, ${run.pendingAfter} pending, ` +
    `${run.checked ?? 0} re-checked (${run.changed ?? 0} changed).`,
);
