/**
 * Appending to data/sources/image-place-exclusions.json (#385): a describe batch that leaves out an
 * image fact's place because the picture clearly contradicts it records that here, so the builders
 * unlink the image from the place (#382). Rows are schema-checked, must still apply (the same test
 * `data:audit` runs: the image is on a crawled page and an image fact for it names the place) and
 * are never added twice (same image, same place, case ignored).
 */
import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { FrontierEntry, ImagePlaceExclusion, PageExtraction } from "@tuttemuj/schema";
import { Schema } from "effect";
import { readJsonl } from "../jsonl.ts";
import { readImagePlaceExclusions } from "./image-place-exclusions.ts";

const FILE = ["sources", "image-place-exclusions.json"] as const;
const norm = (name: string) => name.trim().toLowerCase();
const key = (x: ImagePlaceExclusion) => `${x.imageUrl}\n${norm(x.place)}`;

/** Image URL → the lower-case place names its image facts give, over every crawled page showing it. */
const imageFactNames = async (dataDir: string, imageUrls: ReadonlySet<string>) => {
  const frontier = await readJsonl(join(dataDir, "frontier.jsonl"), FrontierEntry);
  // Page URL → the image URLs we care about on it, with their `[bild n]` position.
  const wanted = new Map<string, { url: string; n: number }[]>();
  // An image on a crawled page gets a (maybe empty) set; one on no page stays missing.
  const names = new Map<string, Set<string>>();
  for (const entry of frontier) {
    if (entry.status !== "fetched") continue;
    (entry.images ?? []).forEach((image, i) => {
      if (!imageUrls.has(image.url)) return;
      wanted.set(entry.url, [...(wanted.get(entry.url) ?? []), { url: image.url, n: i + 1 }]);
      names.set(image.url, names.get(image.url) ?? new Set());
    });
  }
  const pagesDir = join(dataDir, "pages");
  for (const file of await readdir(pagesDir, { recursive: true })) {
    if (!file.endsWith(".json")) continue;
    const raw: unknown = JSON.parse(await readFile(join(pagesDir, file), "utf8"));
    const page = Schema.decodeUnknownSync(PageExtraction)(raw);
    for (const { url, n } of wanted.get(page.sourceUrl) ?? []) {
      const fact = page.images?.find((f) => f.image === n);
      for (const name of fact?.places ?? []) names.get(url)?.add(norm(name));
    }
  }
  return names;
};

/**
 * Checks new exclusion rows against the schema, the crawled pages and the rows already saved.
 * `batchUrls`, when given, limits them to the images of the current describe batch. Gives back the
 * rows to add, the duplicates skipped and the problems (nothing is written).
 */
export async function checkNewImagePlaceExclusions(
  dataDir: string,
  input: unknown,
  batchUrls?: ReadonlySet<string>,
) {
  // `decodeUnknownSync` throws on a row that breaks the schema, so a bad row never gets near the file.
  const rows = Schema.decodeUnknownSync(Schema.Array(ImagePlaceExclusion))(input);
  const existing = await readImagePlaceExclusions(dataDir);
  // No rows (the usual batch): skip reading every page.
  const names =
    rows.length === 0
      ? new Map<string, Set<string>>()
      : await imageFactNames(dataDir, new Set(rows.map((x) => x.imageUrl)));
  const seen = new Set(existing.map(key));
  const fresh: ImagePlaceExclusion[] = [];
  const skipped: ImagePlaceExclusion[] = [];
  const problems: string[] = [];
  for (const x of rows) {
    const factNames = names.get(x.imageUrl);
    if (batchUrls && !batchUrls.has(x.imageUrl))
      problems.push(`exclusion ${x.imageUrl}: image not in the current batch`);
    else if (factNames === undefined)
      problems.push(`exclusion ${x.imageUrl}: image is on no crawled page`);
    else if (!factNames.has(norm(x.place)))
      problems.push(`exclusion ${x.imageUrl}: no image fact for it names "${x.place}"`);
    else if (seen.has(key(x))) skipped.push(x);
    else {
      seen.add(key(x));
      fresh.push(x);
    }
  }
  return { existing, fresh, skipped, problems };
}

/** One row per line, like the hand-written file, so a diff shows one line per exclusion. */
const line = (x: ImagePlaceExclusion) =>
  `  {${Object.entries(x)
    .map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`)
    .join(", ")}}`;

/** Writes the saved rows plus `fresh` atomically (temp file + rename). */
export async function appendImagePlaceExclusions(
  dataDir: string,
  existing: readonly ImagePlaceExclusion[],
  fresh: readonly ImagePlaceExclusion[],
): Promise<void> {
  if (fresh.length === 0) return;
  const path = join(dataDir, ...FILE);
  const text = `[\n${[...existing, ...fresh].map(line).join(",\n")}\n]\n`;
  await writeFile(`${path}.tmp`, text, "utf8");
  await rename(`${path}.tmp`, path);
}
