/**
 * Check Claude's review drafts in .cache/images-review/drafts.json, merge them into
 * data/sources/image-reviews.json (sorted by URL) and delete the temporary JPEGs
 * `images:review-next` fetched (#117).
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:review-save
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ImageReviewDraft, ImageReviews, ImageReviewTask } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";

const config = loadConfig();
const cacheDir = join(config.CACHE_DIR, "images-review");
const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

const batch = Schema.decodeUnknownSync(Schema.Array(ImageReviewTask))(
  await readJson(join(cacheDir, "batch.json")),
);
const drafts = Schema.decodeUnknownSync(Schema.Array(ImageReviewDraft))(
  await readJson(join(cacheDir, "drafts.json")),
);

const inBatch = new Set(batch.map((t) => t.url));
const problems = drafts.flatMap((d) => [
  ...(inBatch.has(d.url) ? [] : [`${d.url}: not in the current batch`]),
  ...(d.gem && !d.gemReason ? [`${d.url}: a gem needs a gemReason`] : []),
  ...(!d.gem && d.gemReason ? [`${d.url}: gemReason without gem`] : []),
]);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const path = join(config.DATA_DIR, "sources", "image-reviews.json");
const existing = await readJson(path).then(
  (v) => Schema.decodeUnknownSync(ImageReviews)(v),
  () => [] as typeof ImageReviews.Type,
);
const reviewedAt = new Date().toISOString();
const byUrl = new Map(existing.map((r) => [r.url as string, r]));
for (const d of drafts) byUrl.set(d.url, { ...d, reviewedAt });
const all = Schema.decodeUnknownSync(ImageReviews)(
  [...byUrl.values()].sort((a, b) => a.url.localeCompare(b.url)),
);
await mkdir(dirname(path), { recursive: true });
await writeFile(path, `${JSON.stringify(all, null, 2)}\n`);

// The site's images are never kept: delete every JPEG of the batch, reviewed or not.
for (const d of new Set(batch.map((t) => dirname(t.jpgPath)))) {
  await rm(d, { recursive: true, force: true });
}
await rm(join(cacheDir, "batch.json"));
await rm(join(cacheDir, "drafts.json"));
const shown = drafts.filter((d) => d.photo && (d.buildingVisible || d.peopleVisible)).length;
console.log(
  `Saved ${drafts.length} of ${batch.length}: ${shown} shown, ${drafts.length - shown} hidden, ${drafts.filter((d) => d.gem).length} gems. ${all.length} reviewed in total. Temp images deleted.`,
);
