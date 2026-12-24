import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PageCache } from "../cache.ts";
import { loadConfig } from "../config.ts";
import { prepareEnrichBatch } from "../extract/enrich.ts";
import { enrichmentPaths } from "../extract/paths.ts";
import { Frontier } from "../frontier.ts";

// `enrich:next [count] [--urls <file>]`: the file has one source URL per line (e.g. building pages).
const args = process.argv.slice(2);
const urlsAt = args.indexOf("--urls");
const urlsFile = urlsAt >= 0 ? args[urlsAt + 1] : undefined;
const limit = Number(
  args.find((a, i) => !a.startsWith("--") && (urlsAt < 0 || i !== urlsAt + 1)) ?? 10,
);
if (!Number.isInteger(limit) || limit <= 0 || (urlsAt >= 0 && !urlsFile)) {
  console.error("Usage: enrich:next [count] [--urls <file>]");
  process.exit(1);
}
const only = urlsFile
  ? new Set(
      readFileSync(urlsFile, "utf8")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    )
  : undefined;

const config = loadConfig();
const paths = enrichmentPaths(config.DATA_DIR, config.CACHE_DIR);
const tasks = await prepareEnrichBatch({
  frontier: await Frontier.load(join(config.DATA_DIR, "frontier.jsonl")),
  cache: new PageCache(config.CACHE_DIR),
  paths,
  limit,
  only,
});

console.log(`Batch: ${tasks.length} page(s) -> ${paths.batch}`);
console.log(`Draft schema: ${paths.schema}`);
for (const t of tasks)
  console.log(`- ${t.sourceUrl}\n  text:  ${t.textPath}\n  draft: ${t.draftPath}`);
