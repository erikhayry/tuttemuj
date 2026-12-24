/**
 * Rasterise data/osm-centre.json to a 4 m grid and add located places as markers.
 * Writes data/grid.json. Offline: `pnpm --filter @tuttemuj/world build-grid`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { GroundTypes, OsmCentre, PlaceEntity, WorldGrid, type WorldMarker } from "@tuttemuj/schema";
import { Schema } from "effect";
import { cellSize } from "./bbox.ts";
import { areaGround, lineStyle } from "./classify.ts";
import { worldModels } from "./models.ts";
import { projector } from "./project.ts";
import { type Pt, Raster } from "./raster.ts";
import { extraBlocks, storeysFor, used } from "./storeys.ts";

const read = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const osm = Schema.decodeUnknownSync(OsmCentre)(read("../data/osm-centre.json"));
const places = Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
  read("../../../data/entities/places.json"),
);

const proj = projector(osm.bbox);
const width = Math.ceil(proj.widthM / cellSize);
const height = Math.ceil(proj.heightM / cellSize);
const toCell = (ring: ReadonlyArray<readonly [number, number]>): Pt[] =>
  ring.map(([lat, lng]) => {
    const [x, y] = proj.toXY(lat, lng);
    return [x / cellSize, y / cellSize];
  });
const g = (name: (typeof GroundTypes)[number]) => GroundTypes.indexOf(name);

const ground = new Raster(width, height);
const building = new Raster(width, height);
const storeys = new Raster(width, height);

// Paint in order, later layers on top: areas, water, lines, buildings.
const areas = osm.features.flatMap((f) => {
  const type = f.tags.building ? undefined : areaGround(f.tags);
  return type ? [{ f, type }] : [];
});
for (const { f, type } of areas.filter((a) => a.type !== "water"))
  for (const r of f.rings) ground.fillPolygon(toCell(r), g(type));
for (const { f } of areas.filter((a) => a.type === "water"))
  for (const r of f.rings) ground.fillPolygon(toCell(r), g("water"));

const lines = osm.features.flatMap((f) => {
  const style = f.tags.building ? undefined : lineStyle(f.tags);
  return style ? [{ f, style }] : [];
});
// Water lines first so bridges (roads) cross the river.
lines.sort((a, b) => Number(b.style.ground === "water") - Number(a.style.ground === "water"));
for (const { f, style } of lines)
  for (const r of f.rings)
    ground.strokeLine(toCell(r), style.halfWidthM / cellSize, g(style.ground));

const buildings = osm.features.filter((f) => f.tags.building);
const buildingOf = new Map<number, number>();
const paintBuilding = (
  rings: ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
  n: number,
  s: number,
) => {
  for (const r of rings) {
    const cells = toCell(r);
    ground.fillPolygon(cells, g("building"));
    building.fillPolygon(cells, n);
    storeys.fillPolygon(cells, s);
  }
};
buildings.forEach((f, i) => {
  buildingOf.set(f.id, i + 1);
  paintBuilding(f.rings, i + 1, storeysFor(f));
});
// Landmarks with no OSM footprint (e.g. the water tower) get numbers after the OSM buildings.
extraBlocks.forEach((b, i) => {
  paintBuilding([b.ring], buildings.length + i + 1, b.storeys);
});

const markers: WorldMarker[] = places.flatMap((p) => {
  const loc = p.location;
  const url = p.mainPage ?? p.pages[0];
  if (!loc || !url) return [];
  const [x, y] = proj.toXY(loc.lat, loc.lng);
  if (x < 0 || y < 0 || x > proj.widthM || y > proj.heightM) return [];
  return [
    {
      id: p.id,
      name: p.name,
      x: Math.round(x),
      y: Math.round(y),
      sourceUrl: url,
      pages: p.pages.length,
    },
  ];
});

const grid = WorldGrid.make({
  attribution:
    "Derived from © OpenStreetMap contributors, ODbL; building storeys © Maanmittauslaitos, CC BY 4.0",
  cellSize,
  width,
  height,
  ground: ground.rle(),
  building: building.rle(),
  storeys: storeys.rle(),
  markers,
  models: worldModels(proj, buildingOf),
});
writeFileSync(new URL("../data/grid.json", import.meta.url), `${JSON.stringify(grid)}\n`);
console.log(
  `Grid ${width}×${height} (${cellSize} m), ${buildings.length} buildings, ${lines.length} lines, ${areas.length} areas, ${markers.length} markers, ${grid.models.length} models.`,
);
console.log(`Storeys from: ${JSON.stringify(used)}, ${extraBlocks.length} extra landmark blocks.`);
