// Every building footprint in the town box, from one Overpass query. The answer is cached in the
// gitignored `.cache/osm/`, so `places:osm-link` can be re-run offline with the same result.
// Delete the cached file to ask OpenStreetMap again.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { IsoDateTime } from "@tuttemuj/schema";
import { Schema } from "effect";

const ENDPOINT = "https://overpass-api.de/api/interpreter";
/** south, west, north, east: Nykarleby with Kovjoki, Alören and Majniemi. */
const BBOX = "63.5,22.42,63.58,22.71";
const QUERY = `[out:json][timeout:90];(way["building"](${BBOX});relation["building"](${BBOX}););out tags geom;`;

const Point = Schema.Struct({ lat: Schema.Number, lon: Schema.Number });
export type Point = typeof Point.Type;

const Element = Schema.Struct({
  type: Schema.Literals(["way", "relation"]),
  id: Schema.Int,
  tags: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  /** A way's outline. */
  geometry: Schema.optionalKey(Schema.Array(Point)),
  /** A relation's parts: its outer and inner ways. */
  members: Schema.optionalKey(
    Schema.Array(Schema.Struct({ geometry: Schema.optionalKey(Schema.Array(Point)) })),
  ),
});
export type OsmElement = typeof Element.Type;

const Answer = Schema.Struct({
  osm3s: Schema.Struct({ timestamp_osm_base: IsoDateTime }),
  elements: Schema.Array(Element),
});
const decodeAnswer = Schema.decodeUnknownSync(Answer);

export async function loadBuildings(cacheDir: string, userAgent: string) {
  const dir = join(cacheDir, "osm");
  const file = join(dir, "buildings.json");
  const cached = await readFile(file, "utf8").catch(() => undefined);
  if (cached) return decodeAnswer(JSON.parse(cached));

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "User-Agent": userAgent },
    body: new URLSearchParams({ data: QUERY }),
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}: wait a few minutes and run again.`);
  const text = await res.text();
  const answer = decodeAnswer(JSON.parse(text));
  await mkdir(dir, { recursive: true });
  await writeFile(file, text, "utf8");
  return answer;
}
