/**
 * Storeys per OSM building for the boxes, first match wins (docs/3d-world.md, section 3):
 * our override → OSM levels/height → data/world/building-heights.json (MML class or its default)
 * → default by OSM type.
 */
import { readFileSync } from "node:fs";
import { BuildingHeightsFile, HeightOverridesFile, type OsmFeature } from "@tuttemuj/schema";
import { Schema } from "effect";
import { storeysOf } from "./classify.ts";

const read = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));

export const heights = Schema.decodeUnknownSync(BuildingHeightsFile)(
  read("../../../data/world/building-heights.json"),
);
export const overrides = Schema.decodeUnknownSync(HeightOverridesFile)(
  read("../../../data/world/height-overrides.json"),
).overrides;

const mml = new Map(heights.buildings.map((b) => [b.osmWayId, b.storeys]));
const own = new Map(overrides.flatMap((o) => (o.osmWayId ? [[o.osmWayId, o.storeys]] : [])));

/** Counts per rule, printed by build-grid. */
export const used = { override: 0, osm: 0, heightsFile: 0, default: 0 };

const count = (rule: keyof typeof used, storeys: number) => {
  used[rule]++;
  return storeys;
};

export const storeysFor = (f: OsmFeature): number => {
  const o = own.get(f.id);
  if (o !== undefined) return count("override", o);
  if (f.tags["building:levels"] || f.tags.height) return count("osm", storeysOf(f.tags));
  const m = mml.get(f.id);
  if (m !== undefined) return count("heightsFile", m);
  return count("default", storeysOf(f.tags));
};

/** Overrides that add a block where OSM has no footprint, as square [lat, lng] rings. */
export const extraBlocks = overrides.flatMap((o) => {
  if (!o.center || !o.sizeM) return [];
  const dLat = o.sizeM / 2 / 110_540;
  const dLng = o.sizeM / 2 / (111_320 * Math.cos((o.center.lat * Math.PI) / 180));
  const { lat, lng } = o.center;
  const ring: Array<readonly [number, number]> = [
    [lat - dLat, lng - dLng],
    [lat - dLat, lng + dLng],
    [lat + dLat, lng + dLng],
    [lat + dLat, lng - dLng],
  ];
  return [{ slug: o.slug, storeys: o.storeys, ring }];
});
