/**
 * The next images for the image review (#117, docs/images.md): images Jev was unsure about
 * (`needsImageReview`) that have no review yet. Each is fetched politely (one at a time,
 * CRAWL_DELAY_MS apart, the crawler's User-Agent) into a temporary folder, converted to a small
 * JPEG for Claude to look at once, and deleted by `images:review-save`.
 *
 * Prints only URLs and paths (no page text). .cache/images-review/batch.json keeps the same.
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:review-next [count=20]
 */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  FrontierEntry,
  ImageClassification,
  ImageReviews,
  type ImageReviewTask,
  needsImageReview,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { prepareImage } from "../images/prepare.ts";
import { readJsonl } from "../jsonl.ts";

const count = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 20);
const config = loadConfig();
const run = promisify(execFile);

const reviewsPath = join(config.DATA_DIR, "sources", "image-reviews.json");
const reviewed = new Set(
  await readFile(reviewsPath, "utf8").then(
    (t) => Schema.decodeUnknownSync(ImageReviews)(JSON.parse(t)).map((r) => r.url as string),
    () => [] as string[],
  ),
);
const classes = await readJsonl(join(config.DATA_DIR, "images.jsonl"), ImageClassification);
const frontier = await readJsonl(join(config.DATA_DIR, "frontier.jsonl"), FrontierEntry);

// Where each image is shown (its page), and the larger version it links to, if any.
const pageOf = new Map<string, { pageUrl: string; fullUrl?: string }>();
for (const entry of frontier) {
  for (const image of entry.images ?? []) {
    if (!pageOf.has(image.url))
      pageOf.set(image.url, {
        pageUrl: entry.url,
        ...(image.fullUrl ? { fullUrl: image.fullUrl } : {}),
      });
  }
}
const candidates = classes.filter(
  (c) => needsImageReview(c) && !reviewed.has(c.url) && pageOf.has(c.url),
);

const IMAGE_FILE = /\.(jpe?g|png|gif)$/i;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dir = await mkdtemp(join(tmpdir(), "tuttemuj-review-"));
const tasks: ImageReviewTask[] = [];
let requests = 0;

for (const c of candidates) {
  if (tasks.length >= count) break;
  if (requests++ > 0) await sleep(config.CRAWL_DELAY_MS);
  const where = pageOf.get(c.url);
  if (!where) continue;
  const fetchUrl = where.fullUrl && IMAGE_FILE.test(where.fullUrl) ? where.fullUrl : c.url;
  const src = join(dir, `src-${tasks.length}`);
  const jpgPath = join(dir, `image-${tasks.length + 1}.jpg`);
  try {
    const res = await fetch(fetchUrl, {
      headers: { "User-Agent": config.USER_AGENT },
      signal: AbortSignal.timeout(config.CRAWL_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(src, Buffer.from(await res.arrayBuffer()));
    await prepareImage(src, jpgPath);
    // Smaller than Jev needs: enough to tell a photo from a drawing, and light on Claude's context.
    await run("sips", ["-Z", "640", jpgPath]);
  } catch (err) {
    console.error(`skip ${c.url}: ${err instanceof Error ? err.message : err}`);
    continue;
  } finally {
    await rm(src, { force: true });
  }
  tasks.push({ url: c.url, pageUrl: where.pageUrl, jpgPath });
}

const batchDir = join(config.CACHE_DIR, "images-review");
await mkdir(batchDir, { recursive: true });
await writeFile(join(batchDir, "batch.json"), `${JSON.stringify(tasks, null, 2)}\n`);
console.log(JSON.stringify(tasks, null, 2));
console.error(`${candidates.length} images to review; handed out ${tasks.length}.`);
