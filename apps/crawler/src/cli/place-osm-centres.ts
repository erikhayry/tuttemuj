/**
 * Add the centroid of each linked OSM footprint to data/sources/place-osm.json (`centre`, #208), so
 * `/images-describe` camera points are reproducible without a local cache. One polite Overpass
 * request for all linked ways and relations (`out geom` gives each way's node coordinates).
 *
 * Usage: pnpm --silent --filter @tuttemuj/crawler place-osm:centres
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { GeoPoint, PlaceOsmFile } from "@tuttemuj/schema";
import { Schema } from "effect";
import { loadConfig } from "../config.ts";

const config = loadConfig();
const path = join(config.DATA_DIR, "sources", "place-osm.json");
const file = Schema.decodeUnknownSync(PlaceOsmFile)(JSON.parse(await readFile(path, "utf8")));

const ids = (type: "way" | "relation") =>
  file.linked.filter((l) => l.osmType === type).map((l) => l.osmId);
const ways = ids("way");
const relations = ids("relation");
const query = `[out:json][timeout:60];(${ways.length ? `way(id:${ways.join(",")});` : ""}${
  relations.length ? `relation(id:${relations.join(",")});` : ""
});out geom;`;

// Only the parts of the Overpass answer we use, checked at the boundary.
const Point = Schema.Struct({ lat: Schema.Number, lon: Schema.Number });
const Element = Schema.Struct({
  type: Schema.String,
  id: Schema.Number,
  geometry: Schema.optionalKey(Schema.Array(Point)),
  members: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        role: Schema.String,
        geometry: Schema.optionalKey(Schema.Array(Point)),
      }),
    ),
  ),
});
const Answer = Schema.Struct({ elements: Schema.Array(Element) });

const res = await fetch("https://overpass-api.de/api/interpreter", {
  method: "POST",
  headers: {
    // A plain, generic User-Agent: Overpass answers 406 to the crawler's (it carries a URL).
    "User-Agent": "TuttemujBot/0.1",
    Accept: "application/json",
    "Content-Type": "application/x-www-form-urlencoded",
  },
  body: new URLSearchParams({ data: query }),
  signal: AbortSignal.timeout(90_000),
});
if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
const answer = Schema.decodeUnknownSync(Answer)(await res.json());

type P = typeof Point.Type;
/**
 * Area centroid of a closed ring (shoelace formula); the plain mean if the ring has no area.
 * Worked out relative to the ring's first node: with raw coordinates (63 × 22) the products cancel
 * out on a small building and the centre lands tens of metres off (klockstapeln: 29 m, #273).
 */
const ringCentroid = (ring: readonly P[]): { c: GeoPoint; a: number } => {
  const o = ring[0] as P;
  let a = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const p = ring[i] as P;
    const q = ring[i + 1] as P;
    const [px, py, qx, qy] = [p.lon - o.lon, p.lat - o.lat, q.lon - o.lon, q.lat - o.lat];
    const f = px * qy - qx * py;
    a += f;
    x += (px + qx) * f;
    y += (py + qy) * f;
  }
  if (Math.abs(a) < 1e-14) {
    const n = ring.length;
    return {
      c: {
        lat: ring.reduce((s, p) => s + p.lat, 0) / n,
        lng: ring.reduce((s, p) => s + p.lon, 0) / n,
      },
      a: 0,
    };
  }
  return { c: { lat: o.lat + y / (3 * a), lng: o.lon + x / (3 * a) }, a: Math.abs(a / 2) };
};

const round = (n: number) => Math.round(n * 1e6) / 1e6;
const centres = new Map<string, GeoPoint>();
for (const e of answer.elements) {
  // A relation's centre is the area-weighted centre of its outer rings.
  const rings =
    e.type === "way"
      ? [e.geometry ?? []]
      : (e.members ?? []).filter((m) => m.role === "outer").map((m) => m.geometry ?? []);
  const parts = rings.filter((r) => r.length > 2).map(ringCentroid);
  const total = parts.reduce((s, p) => s + p.a, 0);
  if (parts.length === 0) continue;
  const w = (p: { a: number }) => (total > 0 ? p.a / total : 1 / parts.length);
  const c = {
    lat: round(parts.reduce((s, p) => s + p.c.lat * w(p), 0)),
    lng: round(parts.reduce((s, p) => s + p.c.lng * w(p), 0)),
  };
  centres.set(`${e.type}/${e.id}`, Schema.decodeUnknownSync(GeoPoint)(c));
}

const linked = file.linked.map((l) => {
  const centre = centres.get(`${l.osmType}/${l.osmId}`);
  return centre ? { ...l, centre } : l;
});
const out = Schema.encodeSync(PlaceOsmFile)({ ...file, linked });
await writeFile(path, `${JSON.stringify(out, null, 2)}\n`);
console.log(
  `Centres for ${linked.filter((l) => l.centre).length} of ${file.linked.length} linked places (${centres.size} footprints).`,
);
