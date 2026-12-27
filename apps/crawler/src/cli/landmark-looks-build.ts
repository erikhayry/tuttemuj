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
import { landmarkLooks } from "../images/landmark-looks.ts";
import { readRedescribes } from "../images/redescribe.ts";
import { readJsonl } from "../jsonl.ts";

const config = loadConfig();
const rows = await readJsonl(join(config.DATA_DIR, "derived", "image-scenes.jsonl"), ImageScene);
const skip = new Set((await readRedescribes(config.DATA_DIR, rows)).keys());
// Decode the result before writing: the file is checked at the I/O boundary.
const looks = Schema.decodeUnknownSync(LandmarkLooks)(landmarkLooks(latestScenes(rows), skip));
await writeFile(
  join(config.DATA_DIR, "derived", "landmark-looks.json"),
  `${JSON.stringify(looks, null, 2)}\n`,
);
console.log(
  `landmark looks: ${looks.length} landmarks, ${looks.flatMap((l) => l.looks).length} looks.`,
);
