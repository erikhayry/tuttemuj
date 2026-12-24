/**
 * One polite Overpass request for buildings, highways, water and landuse in the centre bbox.
 * Saves a trimmed copy (ids, a few tags, outer rings) to data/osm-centre.json.
 * Run rarely: `pnpm --filter @tuttemuj/world fetch-osm`.
 */
import { writeFileSync } from "node:fs";
import { OsmCentre, type OsmFeature } from "@tuttemuj/schema";
import { Schema } from "effect";
import { centreBbox } from "./bbox.ts";

const endpoint = "https://overpass-api.de/api/interpreter";
const keepTags = [
  "building",
  "highway",
  "waterway",
  "natural",
  "water",
  "landuse",
  "leisure",
  "amenity",
  "name",
  "building:levels",
  "height",
  "man_made",
  "bridge",
  "layer",
];

const { south, west, north, east } = centreBbox;
const box = `${south},${west},${north},${east}`;
const query = `[out:json][timeout:180];
(
  way["building"](${box});
  relation["building"](${box});
  way["highway"](${box});
  way["waterway"](${box});
  way["natural"~"water|wood|sand|beach|wetland"](${box});
  relation["natural"="water"](${box});
  way["landuse"](${box});
  way["leisure"~"park|pitch|garden|playground"](${box});
);
out geom;`;

// Overpass's own JSON: only the parts we read are described, the rest is ignored.
const LatLon = Schema.Struct({ lat: Schema.Number, lon: Schema.Number });
const Element = Schema.Struct({
  type: Schema.String,
  id: Schema.Number,
  tags: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  geometry: Schema.optionalKey(Schema.Array(LatLon)),
  members: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({ role: Schema.String, geometry: Schema.optionalKey(Schema.Array(LatLon)) }),
    ),
  ),
});
const Response = Schema.Struct({ elements: Schema.Array(Element) });

const toRing = (pts: ReadonlyArray<{ lat: number; lon: number }>) =>
  pts.map((p) => [Number(p.lat.toFixed(7)), Number(p.lon.toFixed(7))] as const);

const res = await fetch(endpoint, {
  method: "POST",
  headers: {
    "User-Agent": "tuttemuj-world-prototype/0.1",
    "Content-Type": "application/x-www-form-urlencoded",
  },
  body: `data=${encodeURIComponent(query)}`,
});
if (!res.ok) {
  console.error(`Overpass answered ${res.status}. Wait several minutes before trying again.`);
  process.exit(1);
}
const { elements } = Schema.decodeUnknownSync(Response)(await res.json());

const features: OsmFeature[] = [];
for (const el of elements) {
  const tags = Object.fromEntries(
    Object.entries(el.tags ?? {}).filter(([k]) => keepTags.includes(k)),
  );
  const rings =
    el.type === "way" && el.geometry
      ? [toRing(el.geometry)]
      : (el.members ?? [])
          .filter((m) => m.role === "outer" && m.geometry)
          .map((m) => toRing(m.geometry ?? []));
  if (rings.length > 0) features.push({ id: el.id, tags, rings });
}

const out = OsmCentre.make({
  attribution: "© OpenStreetMap contributors",
  fetchedAt: new Date().toISOString(),
  bbox: centreBbox,
  features,
});
writeFileSync(new URL("../data/osm-centre.json", import.meta.url), `${JSON.stringify(out)}\n`);
console.log(`Saved ${features.length} features (${elements.length} elements).`);
