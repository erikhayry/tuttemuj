/**
 * The next images for `/images-describe` (docs/images-describe.md). Picks showable images that are
 * not described yet, one per page: captions that name the camera spot first, then images tied to two
 * located places with a tall landmark (#217), then one located place, building views first. Each
 * image is fetched politely (one at a time, CRAWL_DELAY_MS apart, the crawler's User-Agent) into a
 * temporary folder and converted to a JPEG for Claude to look at. `images:describe-save` deletes it.
 *
 * Prints, per image, the JPEG path and the page context (title, alt text, the page's facts for the
 * image, located places on the page and near them). The alt text is the page's words, so the output
 * goes to stdout only; .cache/images-describe/batch.json keeps just URLs and paths.
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:describe-next [count=10]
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
  PageExtraction,
  PlaceOsmFile,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import {
  describeCandidates,
  hintsColourised,
  namesCameraSpot,
  nearbyPlaces,
} from "../images/describe-candidates.ts";
import { prepareImage } from "../images/prepare.ts";
import { readJsonl } from "../jsonl.ts";

const count = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 10);
const config = loadConfig();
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
const scenes = await readJsonl(join(config.DATA_DIR, "derived", "image-scenes.jsonl"), ImageScene);
const frontier = await readJsonl(join(config.DATA_DIR, "frontier.jsonl"), FrontierEntry);
const entries = await readGazetteerEntries(config.DATA_DIR);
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
const withOsm = <P extends { lat: number; lng: number }>(p: P, name: string) => {
  const c = osmCentres[name];
  return c ? { ...p, osmCentre: c } : p;
};

const candidates = describeCandidates({
  pages,
  frontier: frontier.filter((e) => e.status === "fetched"),
  classes,
  done: new Set(scenes.map((s) => s.url)),
});

// Copies (#213): a byte-identical file (same SHA-1) is linked to the row already described, without
// asking Claude again. A file with the same name but no fingerprint yet (older rows) is only pointed
// out (`maybeCopyOf`), for Claude to compare by eye.
const bySha1 = new Map(scenes.flatMap((s) => (s.fingerprint ? [[s.fingerprint.sha1, s.url]] : [])));
const fileName = (url: string) => basename(new URL(url).pathname).toLowerCase();
const byName = new Map(scenes.map((s) => [fileName(s.url), s.url]));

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
  let fingerprint: { bytes: number; sha1: string } | undefined;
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
  } catch (err) {
    console.error(`skip ${c.image.url}: ${err instanceof Error ? err.message : err}`);
    out.push(null); // counts as a request, so the next one still waits
    continue;
  } finally {
    await rm(src, { force: true });
  }
  const task = { url: c.image.url, pageUrl: c.page.sourceUrl, jpgPath, fingerprint };
  const copyOf = fingerprint && bySha1.get(fingerprint.sha1);
  if (copyOf) {
    // Nothing for Claude to look at: images:describe-save copies the described row.
    tasks.push({ ...task, copyOf });
    copies++;
    console.error(`copy ${c.image.url} = ${copyOf}`);
    continue;
  }
  if (fingerprint) bySha1.set(fingerprint.sha1, c.image.url);
  const colourHint = hintsColourised(c);
  tasks.push({ ...task, ...(colourHint ? { colourHint: true as const } : {}) });
  const maybeCopyOf = byName.get(fileName(c.image.url));
  const centre = c.located[0];
  out.push({
    url: c.image.url,
    pageUrl: c.page.sourceUrl,
    jpgPath,
    pageTitle: c.page.title,
    pageType: c.page.pageType,
    ...(c.image.alt ? { alt: c.image.alt } : {}),
    ...(c.fact ? { fact: c.fact } : {}),
    pagePlaces: c.page.places.flatMap((p) =>
      // `gazetteer` is the name `images:describe-save` accepts for this place.
      p.geo
        ? [
            withOsm(
              { name: p.name, gazetteer: p.geo.gazetteerName, lat: p.geo.lat, lng: p.geo.lng },
              p.geo.gazetteerName,
            ),
          ]
        : [],
    ),
    nearby: centre ? nearbyPlaces(entries, centre).map((n) => withOsm(n, n.name)) : [],
    namesSpot: namesCameraSpot(c),
    ...(colourHint ? { colourHint } : {}),
    ...(maybeCopyOf ? { maybeCopyOf } : {}),
  });
  console.error(`${tasks.length - copies}/${count} ${c.image.url}`);
}

const batchDir = join(config.CACHE_DIR, "images-describe");
await mkdir(batchDir, { recursive: true });
await writeFile(join(batchDir, "batch.json"), `${JSON.stringify(tasks, null, 2)}\n`);
console.log(JSON.stringify(out.filter(Boolean), null, 2));
console.error(
  `${candidates.length} showable images not described; handed out ${tasks.length - copies}, ${copies} copies linked.`,
);
