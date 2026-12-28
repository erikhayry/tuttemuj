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
 * gazetteer main name (`factPlaces`, #314). `--brief` ends with one more line,
 * `{"landmarkLooks":[…]}` (#374): the names in data/derived/landmark-looks.json, the only ones a
 * `landmark looks:` place may use when the page and `nearby` do not list it. `--brief` also marks
 * `offsite: true` on images likely not of Nykarleby (ranked last in their tier, #397; every
 * `vykort/ILL/` image, #410). Both forms
 * give a `maybeCopyOf` image `maybeCopyPlaces`: the described row's place names (#397).
 *
 * The closing count is images, not pages (#273): it drops by about one per image described.
 *
 * Takes the machine-wide site-fetch lock first (#132, #285, site-lock.ts) and exits 75 without
 * fetching anything when another fetcher (a crawl, classify or another clone's describe) holds it. `images:describe-save` gives it back.
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler images:describe-next [count=10] [--brief]
 */
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ImageDescribeTask } from "@tuttemuj/schema";
import { loadConfig } from "../config.ts";
import { copyIndex } from "../images/describe-copies.ts";
import { readLandmarkLookNames } from "../images/describe-evidence.ts";
import { fetchForDescribe } from "../images/describe-fetch.ts";
import { hintsColourised, hintsColourisedByWords } from "../images/describe-hints.ts";
import { loadDescribeQueue } from "../images/describe-load.ts";
import { offsite } from "../images/describe-offsite.ts";
import { describeOutput } from "../images/describe-output.ts";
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

// Loading and ranking (describe-load.ts, describe-candidates.ts); copies (describe-copies.ts).
const { candidates, queued, classes, scenes, redo, entries, canonical, target, osmCentres } =
  await loadDescribeQueue(config);
const copiesIndex = copyIndex(scenes);
// The places of each described row, for `maybeCopyPlaces` (#397). Our own derived names.
const placesByUrl = new Map(scenes.map((s) => [s.url, s.places.map((p) => p.name)]));
const copyPlaces = (url: string) => placesByUrl.get(url) ?? [];
const isOffsite = offsite(canonical);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// A folder of our own under the system temp dir (TMPDIR), deleted by images:describe-save.
const dir = await mkdtemp(join(tmpdir(), "tuttemuj-describe-"));
const tasks: ImageDescribeTask[] = [];
const out = [];
let copies = 0;

for (const c of candidates) {
  if (tasks.length - copies >= count) break;
  if (tasks.length > 0 || out.length > 0) await sleep(config.CRAWL_DELAY_MS);
  const fetched = await fetchForDescribe(config, c, dir, tasks.length);
  if (!fetched) {
    out.push(null); // counts as a request, so the next one still waits
    continue;
  }
  const { jpgPath, fingerprint } = fetched;
  const task = { url: c.image.url, pageUrl: c.page.sourceUrl, jpgPath, fingerprint };
  // A re-described image matches its own old row (and that row's copies): never a copy (#340).
  const isRedo = redo.has(c.image.url);
  const copyOf = !isRedo ? copiesIndex.exact(fingerprint) : undefined;
  if (copyOf) {
    // Nothing for Claude to look at: images:describe-save copies the described row.
    tasks.push({ ...task, copyOf });
    copies++;
    console.error(`copy ${c.image.url} = ${copyOf}`);
    continue;
  }
  const maybeCopyOf = copiesIndex.maybeAndAdd(c.image.url, fingerprint);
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
      ...(maybeCopyOf ? { maybeCopyOf, copyPlaces: copyPlaces(maybeCopyOf) } : {}),
      offsite: isOffsite(c),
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
// Our own derived names, not page text, so they may go in the brief output (#374).
const looksLine = brief
  ? [JSON.stringify({ landmarkLooks: await readLandmarkLookNames(config.DATA_DIR) })]
  : [];
console.log(
  brief
    ? [...shown.map((o) => JSON.stringify(o)), ...looksLine].join("\n")
    : JSON.stringify(shown, null, 2),
);
console.error(
  `${queued} showable images not described (on ${candidates.length} pages); handed out ${tasks.length - copies}, ${copies} copies linked.`,
);
