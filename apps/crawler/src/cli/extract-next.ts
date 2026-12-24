import { join } from "node:path";
import { PageCache } from "../cache.ts";
import { loadConfig } from "../config.ts";
import { prepareBatch } from "../extract/extract.ts";
import { extractionPaths } from "../extract/paths.ts";
import { Frontier } from "../frontier.ts";

// `extract:next [count] [--version n]`: --version redoes only pages saved with extraction version n.
const args = process.argv.slice(2);
const versionAt = args.indexOf("--version");
const onlyVersion = versionAt >= 0 ? Number(args[versionAt + 1]) : undefined;
if (versionAt >= 0) args.splice(versionAt, 2);
const limit = Number(args[0] ?? 10);
if (
  !Number.isInteger(limit) ||
  limit <= 0 ||
  (onlyVersion !== undefined && !Number.isInteger(onlyVersion))
) {
  console.error("Usage: extract:next [count] [--version n]");
  process.exit(1);
}

const config = loadConfig();
const paths = extractionPaths(config.DATA_DIR, config.CACHE_DIR);
const tasks = await prepareBatch({
  frontier: await Frontier.load(join(config.DATA_DIR, "frontier.jsonl")),
  cache: new PageCache(config.CACHE_DIR),
  paths,
  limit,
  onlyVersion,
});

console.log(`Batch: ${tasks.length} page(s) -> ${paths.batch}`);
console.log(`Draft schema: ${paths.schema}`);
for (const t of tasks)
  console.log(`- ${t.sourceUrl}\n  text:  ${t.textPath}\n  draft: ${t.draftPath}`);
