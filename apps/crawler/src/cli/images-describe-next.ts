/**
 * The next images for `/images-describe` (docs/images-describe.md). Picks showable images that are
 * not described yet, one per page: captions that name the camera spot first, then outdoor views of
 * located places, portraits, indoor and event photos last (#314, `tier` in describe-candidates.ts). Each
 * image is fetched politely (one at a time, CRAWL_DELAY_MS apart, the crawler's User-Agent) into a
 * temporary folder and converted to a JPEG for Claude to look at. `images:describe-save` deletes it.
 *
 * Prints, per image, the JPEG path and the page context (title, alt text, the page's facts for the
 * image, located places on the page and near them). The alt text is the page's words, so the output
 * goes to stdout only; .cache/images-describe/batch.json keeps just URLs and paths.
 *
 * `--brief` (#267) leaves out the title and alt text and prints one compact JSON line per image, so
 * an agent's output stays small and holds no page text. It adds each image's queue `tier` and
 * `lowered: true` when it was ranked lower in its tier (#335). Both forms map each `fact.places` name to its
 * gazetteer main name (`factPlaces`, #314).
 *
 * The closing count is images, not pages (#273): it drops by about one per image described.
 *
 * Takes the machine-wide site-fetch lock first (#132, #285, site-lock.ts) and exits 75 without
 * fetching anything when another fetcher (a crawl, classify or another clone's describe) holds it. `images:describe-save` gives it back.
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:describe-next [count=10] [--brief]
 */
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import {
  FrontierEntry,
  ImageClassification,
  type ImageDescribeTask,
  ImageScene,
  latestScenes,
  PageExtraction,
  PlaceOsmFile,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { readPlaceTarget } from "../entities/place-target.ts";
import { canonicalName } from "../gazetteer/canonical.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import { describeCandidates } from "../images/describe-candidates.ts";
import { hintsColourised, hintsColourisedByWords } from "../images/describe-hints.ts";
import { describeOutput } from "../images/describe-output.ts";
import { dHash } from "../images/dhash.ts";
import { findCopy, nameKey, nearCopy } from "../images/find-copy.ts";
import { prepareImage } from "../images/prepare.ts";
import { readRedescribes } from "../images/redescribe.ts";
import { readJsonl } from "../jsonl.ts";
import { acquireLock, heldMessage, LOCK_HELD_EXIT } from "../site-lock.ts";

const args = process.argv.slice(2);
const count = Number(args.find((a) => /^\d+$/.test(a)) ?? 10);
// --brief (#267): no page title or alt text, one compact line per image (see describe-output.ts).
const brief = args.includes("--brief");
const config = loadConfig();
// Only one fetcher at a time (#132, #285): stop before reading or fetching anything.
const heldBy = await acquireLock(config, "images:describe");
if (heldBy) {
  console.error(heldMessage(heldBy));
  process.exit(LOCK_HELD_EXIT);
}
const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

const pagesDir = join(config.DATA_DIR, "pages");
const pages: PageExtraction[] = [];
for (const file of (await readdir(pagesDir, { recursive: true })).filter((f) =>
  f.endsWith(".json"),
)) {
  pages.push(Schema.decodeUnknownSync(PageExtraction)(await readJson(join(pagesDir, file))));
}
const classes = new Map(
  (await readJsonl(join(config.DATA_DIR, "images.jsonl"), ImageClassification)).map((c) => [
    c.url,
    c,
  ]),
);
const allScenes = await readJsonl(
  join(config.DATA_DIR, "derived", "image-scenes.jsonl"),
  ImageScene,
);
// Re-describes (#340): listed images whose latest row is older than the entry go first, and their
// new row wins over the old one (`latestScenes`).
const redo = await readRedescribes(config.DATA_DIR, allScenes);
const scenes = latestScenes(allScenes);
const frontier = await readJsonl(join(config.DATA_DIR, "frontier.jsonl"), FrontierEntry);
const entries = await readGazetteerEntries(config.DATA_DIR);
const canonical = canonicalName(entries);
const target = await readPlaceTarget(config.DATA_DIR, entries);
// Building footprint centroids from OSM (`centre` in data/sources/place-osm.json, #121, #208),
// keyed by gazetteer name. Some place points are too rough to tell left from right (#131).
const placeOsm = Schema.decodeUnknownSync(PlaceOsmFile)(
  await readJson(join(config.DATA_DIR, "sources", "place-osm.json")),
);
const osmCentres = Object.fromEntries(
  placeOsm.linked.flatMap((l) =>
    l.centre ? [[l.placeName, { ...l.centre, osm: `${l.osmType}/${l.osmId}` }]] : [],
  ),
);

const describedPerPage = new Map<string, number>();
for (const s of scenes) describedPerPage.set(s.pageUrl, (describedPerPage.get(s.pageUrl) ?? 0) + 1);
// Destructuring, like `const { a, b } = obj` in any JS: the queue and its real size (#273).
const { candidates, queued } = describeCandidates({
  pages,
  frontier: frontier.filter((e) => e.status === "fetched"),
  classes,
  done: new Set(scenes.map((s) => s.url).filter((u) => !redo.has(u))),
  describedPerPage,
  redo: new Set(redo.keys()),
});

// Copies (#213): a byte-identical file (same SHA-1) is linked to the row already described, without
// asking Claude again. A file with the same name, the same stem give or take one suffix letter
// (#309), (#273) a near-identical picture (dHash), or (#319) a stem one letter apart with a loosely
// similar picture, is only pointed out (`maybeCopyOf`), for Claude to compare by eye. Images handed out earlier in the same run count too.
const bySha1 = new Map(scenes.flatMap((s) => (s.fingerprint ? [[s.fingerprint.sha1, s.url]] : [])));
const fileName = (url: string) => basename(new URL(url).pathname).toLowerCase();
const byName = new Map(scenes.map((s) => [fileName(s.url), s.url]));
// Same stem give or take one suffix letter (#309, `nameKey`): catches old rows that have no dHash.
const byStem = new Map(
  scenes.flatMap((s): [string, string][] => {
    const key = nameKey(s.url);
    return key ? [[key, s.url]] : [];
  }),
);
const stemCopy = (url: string) => {
  const key = nameKey(url);
  const hit = key ? byStem.get(key) : undefined;
  return hit !== url ? hit : undefined;
};
const byHash = scenes.flatMap((s): [string, string][] =>
  s.fingerprint?.dhash ? [[s.fingerprint.dhash, s.url]] : [],
);

const IMAGE_FILE = /\.(jpe?g|png|gif)$/i;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// A folder of our own under the system temp dir (TMPDIR), deleted by images:describe-save.
const dir = await mkdtemp(join(tmpdir(), "tuttemuj-describe-"));
const tasks: ImageDescribeTask[] = [];
const out = [];
let copies = 0;

for (const c of candidates) {
  if (tasks.length - copies >= count) break;
  if (tasks.length > 0 || out.length > 0) await sleep(config.CRAWL_DELAY_MS);
  // The larger version the thumbnail links to, when there is one: landmarks are easier to see.
  const fetchUrl =
    c.image.fullUrl && IMAGE_FILE.test(c.image.fullUrl) ? c.image.fullUrl : c.image.url;
  const src = join(dir, `src-${tasks.length}`);
  let fingerprint: { bytes: number; sha1: string; dhash?: string } | undefined;
  const jpgPath = join(dir, `image-${tasks.length + 1}.jpg`);
  try {
    const res = await fetch(fetchUrl, {
      headers: { "User-Agent": config.USER_AGENT },
      signal: AbortSignal.timeout(config.CRAWL_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    fingerprint = { bytes: bytes.length, sha1: createHash("sha1").update(bytes).digest("hex") };
    await writeFile(src, bytes);
    await prepareImage(src, jpgPath);
    fingerprint = { ...fingerprint, dhash: await dHash(jpgPath) };
  } catch (err) {
    console.error(`skip ${c.image.url}: ${err instanceof Error ? err.message : err}`);
    out.push(null); // counts as a request, so the next one still waits
    continue;
  } finally {
    await rm(src, { force: true });
  }
  const task = { url: c.image.url, pageUrl: c.page.sourceUrl, jpgPath, fingerprint };
  // A re-described image matches its own old row (and that row's copies): never a copy (#340).
  const isRedo = redo.has(c.image.url);
  const copyOf = !isRedo && fingerprint ? bySha1.get(fingerprint.sha1) : undefined;
  if (copyOf) {
    // Nothing for Claude to look at: images:describe-save copies the described row.
    tasks.push({ ...task, copyOf });
    copies++;
    console.error(`copy ${c.image.url} = ${copyOf}`);
    continue;
  }
  if (fingerprint) bySha1.set(fingerprint.sha1, c.image.url);
  const sameName = byName.get(fileName(c.image.url));
  const maybeCopyOf =
    (sameName !== c.image.url ? sameName : undefined) ??
    stemCopy(c.image.url) ??
    findCopy(byHash, fingerprint?.dhash, c.image.url) ??
    nearCopy(byHash, fingerprint?.dhash, c.image.url);
  if (fingerprint?.dhash) byHash.push([fingerprint.dhash, c.image.url]);
  byName.set(fileName(c.image.url), byName.get(fileName(c.image.url)) ?? c.image.url);
  const key = nameKey(c.image.url);
  if (key && !byStem.has(key)) byStem.set(key, c.image.url);
  const colourHint = hintsColourised(c);
  // Only the file name hints (#319): the save step notes it softly.
  const hintByName = colourHint && !hintsColourisedByWords(c);
  tasks.push({
    ...task,
    ...(colourHint ? { colourHint: true as const } : {}),
    ...(hintByName ? { colourHintByName: true as const } : {}),
  });
  out.push({
    ...describeOutput(c, {
      jpgPath,
      entries,
      osmCentres,
      canonical,
      target,
      colourHint,
      ...(maybeCopyOf ? { maybeCopyOf } : {}),
      brief,
      classification: classes.get(c.image.url),
    }),
    // Our own note on what the old row got wrong; the new draft replaces that row.
    ...(isRedo ? { redescribe: redo.get(c.image.url) } : {}),
  });
  console.error(
    `${tasks.length - copies}/${count} ${c.image.url}${isRedo ? " (re-describe)" : ""}`,
  );
}

const batchDir = join(config.CACHE_DIR, "images-describe");
await mkdir(batchDir, { recursive: true });
await writeFile(join(batchDir, "batch.json"), `${JSON.stringify(tasks, null, 2)}\n`);
const shown = out.filter(Boolean);
console.log(
  brief ? shown.map((o) => JSON.stringify(o)).join("\n") : JSON.stringify(shown, null, 2),
);
console.error(
  `${queued} showable images not described (on ${candidates.length} pages); handed out ${tasks.length - copies}, ${copies} copies linked.`,
);
