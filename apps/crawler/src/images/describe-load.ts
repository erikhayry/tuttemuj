/**
 * Loading for `images:describe-next` (#343): reads data/ (pages, Jev's classes, described scenes,
 * re-describes, the frontier, the gazetteer, place-exclusions and OSM centres) and builds the queue
 * with `describeCandidates`. Offline: nothing here fetches from the site.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  FrontierEntry,
  ImageClassification,
  ImageScene,
  latestScenes,
  PageExtraction,
  PlaceOsmFile,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import type { Config } from "../config.ts";
import { readPlaceTarget } from "../entities/place-target.ts";
import { canonicalName } from "../gazetteer/canonical.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import { readJsonl } from "../jsonl.ts";
import { describeCandidates } from "./describe-candidates.ts";
import { offsite } from "./describe-offsite.ts";
import { applyImagePlaceExclusions } from "./image-place-exclusions.ts";
import { readRedescribes } from "./redescribe.ts";

const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

/** Everything `images:describe-next` needs before its first fetch. */
export async function loadDescribeQueue(config: Config) {
  const pagesDir = join(config.DATA_DIR, "pages");
  const read: PageExtraction[] = [];
  for (const file of (await readdir(pagesDir, { recursive: true })).filter((f) =>
    f.endsWith(".json"),
  )) {
    read.push(Schema.decodeUnknownSync(PageExtraction)(await readJson(join(pagesDir, file))));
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
  // A place a batch found the image doesn't show (#382) leaves its fact, `factPlaces` and `located`.
  const pages = await applyImagePlaceExclusions(config.DATA_DIR, read, frontier);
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
  for (const s of scenes)
    describedPerPage.set(s.pageUrl, (describedPerPage.get(s.pageUrl) ?? 0) + 1);
  // Destructuring, like `const { a, b } = obj` in any JS: the queue and its real size (#273).
  const { candidates, queued } = describeCandidates({
    pages,
    frontier: frontier.filter((e) => e.status === "fetched"),
    classes,
    done: new Set(scenes.map((s) => s.url).filter((u) => !redo.has(u))),
    describedPerPage,
    redo: new Set(redo.keys()),
    offsite: offsite(canonical),
  });
  return { candidates, queued, classes, scenes, redo, entries, canonical, target, osmCentres };
}
