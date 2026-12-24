import { join } from "node:path";
import { parseArgs } from "node:util";
import { PageCache } from "../cache.ts";
import { loadConfig } from "../config.ts";
import { prepareBatch } from "../extract/extract.ts";
import { extractionPaths } from "../extract/paths.ts";
import { Frontier } from "../frontier.ts";

// `extract:next [count] [--max-parts N] [--version n]`: --max-parts caps the tasks (a long page is
// one per part); --version redoes only pages saved with extraction version n.
const { values, positionals } = parseArgs({
  options: { "max-parts": { type: "string" }, version: { type: "string" } },
  allowPositionals: true,
});
const limit = Number(positionals[0] ?? 10);
const maxParts = values["max-parts"] === undefined ? undefined : Number(values["max-parts"]);
const onlyVersion = values.version === undefined ? undefined : Number(values.version);
const isCount = (n: number) => Number.isInteger(n) && n > 0;
if (
  !isCount(limit) ||
  (maxParts !== undefined && !isCount(maxParts)) ||
  (onlyVersion !== undefined && !Number.isInteger(onlyVersion))
) {
  console.error("Usage: extract:next [count] [--max-parts N] [--version n]");
  process.exit(1);
}

const config = loadConfig();
const paths = extractionPaths(config.DATA_DIR, config.CACHE_DIR);
const tasks = await prepareBatch({
  frontier: await Frontier.load(join(config.DATA_DIR, "frontier.jsonl")),
  cache: new PageCache(config.CACHE_DIR),
  paths,
  limit,
  ...(maxParts === undefined ? {} : { maxParts }),
  onlyVersion,
});

const pages = new Set(tasks.map((t) => t.sourceUrl)).size;
console.log(`Batch: ${pages} page(s), ${tasks.length} task(s) -> ${paths.batch}`);
console.log(`Draft schema: ${paths.schema}`);
for (const t of tasks)
  console.log(`- ${t.sourceUrl}\n  text:  ${t.textPath}\n  draft: ${t.draftPath}`);
