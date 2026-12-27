/**
 * Build data/entities/places.json (canonical places) and places-review.json (suspected duplicates)
 * from data/gazetteer.json, data/sources/place-merges.json, generic-place-names.json,
 * place-exclusions.json and data/pages. Each place gets a `mainPage` (see entities/main-page.ts).
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  GenericPlaceName,
  PageExtraction,
  PlaceEntity,
  PlaceExclusion,
  PlaceMerge,
  PlaceReview,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { pickMainPage } from "../entities/main-page.ts";
import { resolvePlaces } from "../entities/places.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import { applyImagePlaceExclusions } from "../images/image-place-exclusions.ts";

const config = loadConfig();
const merges = Schema.decodeUnknownSync(Schema.Array(PlaceMerge))(
  JSON.parse(await readFile(join(config.DATA_DIR, "sources", "place-merges.json"), "utf8")),
);

const generic = Schema.decodeUnknownSync(Schema.Array(GenericPlaceName))(
  JSON.parse(await readFile(join(config.DATA_DIR, "sources", "generic-place-names.json"), "utf8")),
);

const exclusions = Schema.decodeUnknownSync(Schema.Array(PlaceExclusion))(
  JSON.parse(await readFile(join(config.DATA_DIR, "sources", "place-exclusions.json"), "utf8")),
);

const dir = join(config.DATA_DIR, "pages");
const read: PageExtraction[] = [];
for (const file of (await readdir(dir, { recursive: true }))
  .sort()
  .filter((f) => f.endsWith(".json"))) {
  read.push(
    Schema.decodeUnknownSync(PageExtraction)(JSON.parse(await readFile(join(dir, file), "utf8"))),
  );
}
// An image whose fact names a place it doesn't show counts for neither its images nor its main page.
const pages = await applyImagePlaceExclusions(config.DATA_DIR, read);

const resolved = resolvePlaces(
  await readGazetteerEntries(config.DATA_DIR),
  pages,
  merges,
  generic.map((g) => g.name),
  exclusions,
);
const review = resolved.review;
const byUrl = new Map(pages.map((p) => [p.sourceUrl, p]));
const entities = resolved.entities.map((e) => ({ ...e, mainPage: pickMainPage(e, byUrl) }));
const out = join(config.DATA_DIR, "entities");
await mkdir(out, { recursive: true });
await writeFile(
  join(out, "places.json"),
  `${JSON.stringify(Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(entities), null, 2)}\n`,
);
await writeFile(
  join(out, "places-review.json"),
  `${JSON.stringify(Schema.decodeUnknownSync(Schema.Array(PlaceReview))(review), null, 2)}\n`,
);

const located = entities.filter((e) => e.location).length;
console.log(
  `${entities.length} places (${located} with coordinates), ${review.length} items to review.`,
);
