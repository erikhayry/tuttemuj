/**
 * Check Claude's drafts in .cache/images-describe/drafts.json, append them to
 * data/derived/image-scenes.jsonl and delete the temporary JPEGs `images:describe-next` fetched.
 *
 * Checks: every draft is an image of the current batch, with that batch entry's `pageUrl` (#327: batch
 * 15 saved 7 rows with another image's page); every place is a gazetteer name (an alternate
 * name of exactly one entry is saved as that entry's name, #282); a camera
 * point is only worked out from located gazetteer places; `sameAs` names a described image. Tasks
 * that `images:describe-next` found to be byte-identical copies (`copyOf`) get a copy of that row,
 * so both pages link to it (#213). A colour hint without `colourised` is only warned about (softly
 * when only the file name hints, #319). A mirrored scan gets no bearing (#340). A draft for an image
 * that already has a row (a re-describe, data/sources/image-redescribe.json) is appended too: the
 * later row wins (`latestScenes`). A place tagged `printed text:` or `landmark looks:` (#374) may be
 * any gazetteer name not on the page; a landmark-looks one must be in landmark-looks.json.
 * Optional .cache/images-describe/exclusions.json (#385): image-place exclusions for images of this
 * batch whose page fact names a place the picture clearly contradicts; checked with the drafts and
 * appended to data/sources/image-place-exclusions.json (duplicates skipped).
 * Gives back the site-fetch lock (#285) once the images are deleted (#132).
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:describe-save
 */
import { access, readFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  IMAGE_DESCRIBE_VERSION,
  ImageDescribeTask,
  ImageScene,
  ImageSceneDraft,
  normalizeName,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { canonicalName } from "../gazetteer/canonical.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import {
  appendImagePlaceExclusions,
  checkNewImagePlaceExclusions,
} from "../images/add-image-exclusions.ts";
import { evidenceProblems, readLandmarkLookNames } from "../images/describe-evidence.ts";
import { appendJsonl, readJsonl } from "../jsonl.ts";
import { releaseLock } from "../site-lock.ts";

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
const canonical = canonicalName(entries);
const lookNames = new Set(await readLandmarkLookNames(config.DATA_DIR));
const locatedNames = new Set(entries.filter((e) => e.location).map((e) => e.name));
// URL → batch entry, so a draft is checked against the page it was handed out for (#327).
const inBatch = new Map(batch.filter((t) => !t.copyOf).map((t) => [t.url, t]));
const path = join(config.DATA_DIR, "derived", "image-scenes.jsonl");
const scenes = new Map((await readJsonl(path, ImageScene)).map((s) => [s.url, s]));
const draftByUrl = new Map(drafts.map((d) => [d.url, d]));
// Exclusions are optional: no file means none. Checked now, written only after the drafts pass.
const exclusionsPath = join(cacheDir, "exclusions.json");
const hasExclusions = await access(exclusionsPath).then(
  () => true,
  () => false,
);
const exclusions = await checkNewImagePlaceExclusions(
  config.DATA_DIR,
  hasExclusions ? await readJson(exclusionsPath) : [],
  new Set(batch.map((t) => t.url)),
);

const problems = drafts
  .flatMap((d) => [
    ...(inBatch.has(d.url) ? [] : [`${d.url}: image URL not in the current batch`]),
    ...(inBatch.has(d.url) && inBatch.get(d.url)?.pageUrl !== d.pageUrl
      ? [`${d.url}: pageUrl ${d.pageUrl} is not the batch's ${inBatch.get(d.url)?.pageUrl}`]
      : []),
    ...d.places
      .filter((p) => !canonical(p.name))
      .map((p) => `${d.url}: place "${p.name}" is not a gazetteer name`),
    ...d.places.flatMap((p) => evidenceProblems(d.url, p, canonical(p.name), lookNames)),
    ...(d.camera?.fromPlaces ?? [])
      .filter((n) => !locatedNames.has(canonical(n) ?? normalizeName(n)))
      .map((n) => `${d.url}: camera place "${n}" has no coordinates in the gazetteer`),
    ...(d.sameAs && !scenes.has(d.sameAs) && !draftByUrl.has(d.sameAs)
      ? [`${d.url}: sameAs ${d.sameAs} is not described`]
      : []),
    // An AI-generated picture shows nothing that was there (#273): no camera point, no era.
    ...(d.aiGenerated && (d.camera || d.era) ? [`${d.url}: aiGenerated with a camera or era`] : []),
    // Left and right are swapped in a mirrored scan (#340): a point may hold, a bearing never.
    ...(d.mirrored && d.camera?.bearing !== undefined ? [`${d.url}: mirrored with a bearing`] : []),
  ])
  .concat(exclusions.problems);
// A hint from the caption words is worth a second look; a file name ending in "c" alone is weak
// (#319: many are native colour photos), so it is only mentioned, softly.
for (const t of batch.filter((t) => t.colourHint && !draftByUrl.get(t.url)?.colourised)) {
  console.error(
    t.colourHintByName
      ? `info: ${t.url}: file name ends in "c" (weak hint); fine if it is a native colour photo`
      : `note: ${t.url}: caption hints at colour, but colourised is not set`,
  );
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const describedAt = new Date().toISOString();
// Every name passed the checks above, so `canonical` finds it.
const toName = (name: string) => canonical(name) ?? normalizeName(name);
const fingerprints = new Map(batch.flatMap((t) => (t.fingerprint ? [[t.url, t.fingerprint]] : [])));
for (const d of drafts) {
  const fingerprint = fingerprints.get(d.url);
  await appendJsonl(path, {
    ...(fingerprint ? { fingerprint } : {}),
    ...d,
    places: d.places.map((p) => ({ ...p, name: toName(p.name) })),
    ...(d.camera ? { camera: { ...d.camera, fromPlaces: d.camera.fromPlaces.map(toName) } } : {}),
    skillVersion: IMAGE_DESCRIBE_VERSION,
    describedAt,
  });
}

// Byte-identical copies: the described row with this image's URL and page. A gem counts once, and
// `yearMismatch` is about the other page's year (#362), so the copy does not inherit it.
let copied = 0;
for (const t of batch.filter((t) => t.copyOf)) {
  const original = scenes.get(t.copyOf ?? "") ?? draftByUrl.get(t.copyOf ?? "");
  if (!original) {
    console.error(`skip copy ${t.url}: ${t.copyOf} has no row`);
    continue;
  }
  const {
    gem: _gem,
    gemReason: _reason,
    fingerprint: _f,
    yearMismatch: _y,
    ...rest
  } = original as ImageScene;
  await appendJsonl(path, {
    ...rest,
    url: t.url,
    pageUrl: t.pageUrl,
    sameAs: t.copyOf,
    ...(t.fingerprint ? { fingerprint: t.fingerprint } : {}),
    skillVersion: IMAGE_DESCRIBE_VERSION,
    describedAt,
  });
  copied++;
}

// The site's images are never kept: delete every JPEG of the batch, described or not.
for (const dir of new Set(batch.map((t) => dirname(t.jpgPath)))) {
  await rm(dir, { recursive: true, force: true });
}
await rm(join(cacheDir, "batch.json"));
await rm(join(cacheDir, "drafts.json"));
await appendImagePlaceExclusions(config.DATA_DIR, exclusions.existing, exclusions.fresh);
await rm(exclusionsPath, { force: true });
await releaseLock(config, "images:describe");
const counts = {
  replaced: drafts.filter((d) => scenes.has(d.url)).length,
  places: drafts.filter((d) => d.places.length > 0).length,
  camera: drafts.filter((d) => d.camera).length,
};
console.log(
  `Saved ${drafts.length} of ${inBatch.size} images (+${copied} copies, ${counts.replaced} re-described): ${counts.places} with places, ${counts.camera} with a camera point, ${exclusions.fresh.length} image-place exclusions added. Temp images deleted.`,
);
