/**
 * Rank place entities by how many derived facts the analysed pages hold about them and write the
 * top of the list to data/derived/top-places.json (candidates for the game and the 3D world).
 *
 * Usage: pnpm --filter @tuttemuj/crawler places:top [limit=50]
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PageExtraction, PlaceEntity, TopPlaces } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { countPlaceFacts, rankTopPlaces } from "../entities/place-facts.ts";

const limit = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 50);
const config = loadConfig();
const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

const dir = join(config.DATA_DIR, "pages");
const pages: PageExtraction[] = [];
for (const file of (await readdir(dir, { recursive: true })).filter((f) => f.endsWith(".json")))
  pages.push(Schema.decodeUnknownSync(PageExtraction)(await readJson(join(dir, file))));

const places = Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
  await readJson(join(config.DATA_DIR, "entities", "places.json")),
);

// Validate on the way out too: other issues (game, 3D) read this file.
const out = Schema.decodeUnknownSync(TopPlaces)({
  generatedAt: new Date().toISOString(),
  places: rankTopPlaces(places, countPlaceFacts(pages, places), limit),
});
await mkdir(join(config.DATA_DIR, "derived"), { recursive: true });
await writeFile(
  join(config.DATA_DIR, "derived", "top-places.json"),
  `${JSON.stringify(out, null, 2)}\n`,
);

for (const p of out.places)
  console.log(
    `${String(p.facts.total).padStart(4)}  ${p.name}  [${p.kind}]${p.location ? "" : "  (no location)"}`,
  );
console.error(`Wrote ${out.places.length} places to data/derived/top-places.json.`);
