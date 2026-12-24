// OSM buildings for the bbox: one Overpass request, cached in the gitignored .cache/world/
// so a rerun never asks again. OSM data © OpenStreetMap contributors, ODbL.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Schema } from "effect";

const OsmWay = Schema.Struct({
  type: Schema.Literal("way"),
  id: Schema.Int,
  tags: Schema.Record(Schema.String, Schema.String),
  geometry: Schema.Array(Schema.Struct({ lat: Schema.Number, lon: Schema.Number })),
});
export type OsmWay = typeof OsmWay.Type;

// Relations (multipolygons) are skipped: the query asks only for ways.
const OverpassResponse = Schema.Struct({ elements: Schema.Array(OsmWay) });

const USER_AGENT = "TuttemujBot/0.1 (3D world research; one request)";

export const loadOsmBuildings = async (
  cacheFile: string,
  bbox: readonly [number, number, number, number],
): Promise<readonly OsmWay[]> => {
  if (!existsSync(cacheFile)) {
    const query = `[out:json][timeout:60];way["building"](${bbox.join(",")});out tags geom;`;
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ data: query }),
    });
    if (!res.ok) throw new Error(`Overpass ${res.status}`);
    mkdirSync(dirname(cacheFile), { recursive: true });
    writeFileSync(cacheFile, await res.text());
  }
  // Validate at the I/O boundary: a changed Overpass answer fails here, not deep in the join.
  const raw: unknown = JSON.parse(readFileSync(cacheFile, "utf8"));
  return Schema.decodeUnknownSync(OverpassResponse)(raw).elements;
};
