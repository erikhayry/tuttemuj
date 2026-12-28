/**
 * Build data/derived/landmark-looks.json (#340): how the most-seen landmarks look, quoted from our
 * own `places[].evidence` in data/derived/image-scenes.jsonl, for `/images-describe` to check a
 * building in the background against. Offline and deterministic; part of `pnpm data:rebuild`.
 *
 * Usage: pnpm --filter @tuttemuj/crawler landmark-looks:build
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageScene, LandmarkLooks, latestScenes } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { readGazetteerEntries } from "../gazetteer/load.ts";
import { distinguishingLooks } from "../images/landmark-distinct.ts";
import { landmarkLooks } from "../images/landmark-looks.ts";
import { readRedescribes } from "../images/redescribe.ts";
import { readJsonl } from "../jsonl.ts";

const config = loadConfig();
const rows = await readJsonl(join(config.DATA_DIR, "derived", "image-scenes.jsonl"), ImageScene);
const skip = new Set((await readRedescribes(config.DATA_DIR, rows)).keys());
// Buildings and structures only (#378): a gazetteer kind of "building" or "landmark", by any name.
const structures = new Set(
  (await readGazetteerEntries(config.DATA_DIR))
    .filter((e) => e.kind === "building" || e.kind === "landmark")
    .flatMap((e) => [e.name, ...(e.alternateNames ?? [])].map((n) => n.toLowerCase())),
);
// Decode the result before writing: the file is checked at the I/O boundary.
const looks = Schema.decodeUnknownSync(LandmarkLooks)(
  landmarkLooks(latestScenes(rows), skip, (name) => structures.has(name.toLowerCase())),
);
await writeFile(
  join(config.DATA_DIR, "derived", "landmark-looks.json"),
  `${JSON.stringify(looks, null, 2)}\n`,
);
for (const l of looks) {
  console.log(`  ${l.name}: ${l.sightings} sightings, ${l.looks.length} looks`);
  // The look kept to tell kyrkan from klockstapeln (#410): our own words, safe to print.
  for (const d of distinguishingLooks(l.name, l.looks)) console.log(`    tells apart: ${d.look}`);
}
console.log(
  `landmark looks: ${looks.length} landmarks, ${looks.flatMap((l) => l.looks).length} looks.`,
);
