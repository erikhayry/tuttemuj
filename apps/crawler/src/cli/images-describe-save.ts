/**
 * Check Claude's drafts in .cache/images-describe/drafts.json, append them to
 * data/derived/image-scenes.jsonl and delete the temporary JPEGs `images:describe-next` fetched.
 *
 * Checks: every draft is an image of the current batch; every place is a gazetteer name; a camera
 * point is only worked out from located gazetteer places.
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:describe-save
 */
import { readFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  IMAGE_DESCRIBE_VERSION,
  ImageDescribeTask,
  ImageSceneDraft,
  normalizeName,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import { appendJsonl } from "../jsonl.ts";

const config = loadConfig();
const cacheDir = join(config.CACHE_DIR, "images-describe");
const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

const batch = Schema.decodeUnknownSync(Schema.Array(ImageDescribeTask))(
  await readJson(join(cacheDir, "batch.json")),
);
const drafts = Schema.decodeUnknownSync(Schema.Array(ImageSceneDraft))(
  await readJson(join(cacheDir, "drafts.json")),
);

const entries = await readGazetteerEntries(config.DATA_DIR);
const names = new Set(entries.map((e) => e.name));
const locatedNames = new Set(entries.filter((e) => e.location).map((e) => e.name));
const inBatch = new Set(batch.map((t) => t.url));

const problems = drafts.flatMap((d) => [
  ...(inBatch.has(d.url) ? [] : [`${d.url}: not in the current batch`]),
  ...d.places
    .filter((p) => !names.has(normalizeName(p.name)))
    .map((p) => `${d.url}: place "${p.name}" is not a gazetteer name`),
  ...(d.camera?.fromPlaces ?? [])
    .filter((n) => !locatedNames.has(normalizeName(n)))
    .map((n) => `${d.url}: camera place "${n}" has no coordinates in the gazetteer`),
]);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const describedAt = new Date().toISOString();
const path = join(config.DATA_DIR, "derived", "image-scenes.jsonl");
for (const d of drafts) {
  await appendJsonl(path, {
    ...d,
    places: d.places.map((p) => ({ ...p, name: normalizeName(p.name) })),
    ...(d.camera
      ? { camera: { ...d.camera, fromPlaces: d.camera.fromPlaces.map(normalizeName) } }
      : {}),
    skillVersion: IMAGE_DESCRIBE_VERSION,
    describedAt,
  });
}

// The site's images are never kept: delete every JPEG of the batch, described or not.
for (const dir of new Set(batch.map((t) => dirname(t.jpgPath)))) {
  await rm(dir, { recursive: true, force: true });
}
await rm(join(cacheDir, "batch.json"));
await rm(join(cacheDir, "drafts.json"));
const counts = {
  places: drafts.filter((d) => d.places.length > 0).length,
  camera: drafts.filter((d) => d.camera).length,
};
console.log(
  `Saved ${drafts.length} of ${batch.length} images: ${counts.places} with places, ${counts.camera} with a camera point. Temp images deleted.`,
);
