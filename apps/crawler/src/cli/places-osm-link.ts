/**
 * Link the most-mentioned located buildings to their OpenStreetMap footprints and write
 * data/sources/place-osm.json. Several places may share one footprint (different uses over time).
 * Links with `manual: true` are kept as they are. Offline once `.cache/osm/buildings.json` exists,
 * and a re-run on the same input writes the same file.
 *
 * Usage: pnpm --filter @tuttemuj/crawler places:osm-link [limit=50]
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PlaceEntity, PlaceOsmFile, type PlaceOsmLink } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";
import { loadBuildings } from "../gazetteer/osm-buildings.ts";
import { matchPlace } from "../gazetteer/osm-link.ts";

const limit = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 50);
const config = loadConfig();
const userAgent = process.env.OSM_USER_AGENT ?? "TuttemujBot/0.1 (building footprints; low volume)";
const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));
const outPath = join(config.DATA_DIR, "sources", "place-osm.json");

const places = Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
  await readJson(join(config.DATA_DIR, "entities", "places.json")),
);
const previous = Schema.decodeUnknownSync(PlaceOsmFile)(await readJson(outPath));
const { osm3s, elements } = await loadBuildings(config.CACHE_DIR, userAgent);

const top = places
  .filter((p) => p.kind === "building" && p.location)
  .sort((a, b) => b.pages.length - a.pages.length || a.id.localeCompare(b.id))
  .slice(0, limit);
const manual = new Map(previous.linked.filter((l) => l.manual).map((l) => [l.placeId, l]));

const linked: PlaceOsmLink[] = [];
const notLinked: { placeId: string; placeName: string; reason: string }[] = [];
for (const place of top) {
  const ids = { placeId: place.id, placeName: place.name };
  const kept = manual.get(place.id);
  if (kept) {
    linked.push(kept);
    continue;
  }
  const decision = matchPlace(place, elements, top);
  if ("link" in decision) linked.push({ ...ids, ...decision.link });
  else notLinked.push({ ...ids, reason: decision.reason });
}
// A hand-set link survives its place dropping out of the top list.
for (const l of manual.values()) if (!top.some((p) => p.id === l.placeId)) linked.push(l);

const withShared = linked.map((l) => {
  const shared = linked.filter((o) => o.osmId === l.osmId && o.osmType === l.osmType && o !== l);
  return l.manual || shared.length === 0
    ? l
    : {
        ...l,
        evidence: `${l.evidence} Same footprint as ${shared.map((o) => o.placeId).join(", ")}.`,
      };
});

const body = { osmTimestamp: osm3s.timestamp_osm_base, linked: withShared, notLinked };
// Keep the old timestamp when nothing else changed, so a re-run gives no diff.
const { generatedAt, ...before } = previous;
const unchanged =
  JSON.stringify(Schema.decodeUnknownSync(PlaceOsmFile)({ generatedAt, ...body })) ===
  JSON.stringify({ generatedAt, ...before });
const out = Schema.decodeUnknownSync(PlaceOsmFile)({
  generatedAt: unchanged ? generatedAt : new Date().toISOString(),
  ...body,
});
await writeFile(outPath, `${JSON.stringify(out, null, 2)}\n`);
console.error(`${out.linked.length} linked, ${out.notLinked.length} not linked → ${outPath}`);
