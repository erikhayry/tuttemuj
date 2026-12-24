// Builds data/world/building-heights.json: OSM footprints in the town centre with storeys
// from the MML Topographic Database (issue #120, docs/3d-world.md).
// Needs the MML sheet in .cache/mml/ (download steps in the doc). Run: pnpm --filter
// @tuttemuj/world-scripts heights
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BuildingHeightsFile } from "@tuttemuj/schema";
import { Schema } from "effect";
import { bounds, toTm35 } from "./geometry.ts";
import { matchBuilding } from "./match.ts";
import { readMmlBuildings } from "./mml.ts";
import { loadOsmBuildings } from "./osm.ts";

const ROOT = join(import.meta.dirname, "../../..");
/** [south, west, north, east], the town-centre bbox from docs/3d-world.md. */
const BBOX = [63.512, 22.512, 63.533, 22.552] as const;
/** The one 1:25 000 half-sheet (12 × 12 km) that covers the bbox. */
const SHEETS = ["Q3331R"];

const [sw, ne] = [toTm35(BBOX[1], BBOX[0]), toTm35(BBOX[3], BBOX[2])];
// Pad by 100 m so footprints on the bbox edge still find their MML twin.
const box = [sw[0] - 100, sw[1] - 100, ne[0] + 100, ne[1] + 100] as const;

const mml = SHEETS.flatMap((s) =>
  readMmlBuildings(join(ROOT, ".cache/mml", s, `${s}.xml`), box),
).map((m) => ({ ...m, box: bounds(m.ring) }));

const osm = await loadOsmBuildings(join(ROOT, ".cache/world/osm-buildings.json"), BBOX);

const buildings = osm
  .filter((w) => w.geometry.length >= 4)
  .map((w) =>
    matchBuilding(
      {
        id: w.id,
        building: w.tags.building ?? "yes",
        ring: w.geometry.map((p) => toTm35(p.lon, p.lat)),
      },
      mml,
    ),
  )
  .sort((a, b) => a.osmWayId - b.osmWayId);

// Encode through the schema before writing, so a bad row fails here and not in the app.
const file = Schema.encodeSync(BuildingHeightsFile)({
  builtAt: new Date().toISOString().slice(0, 10),
  bbox: [...BBOX],
  mmlSheets: SHEETS,
  attribution: [
    "Building storeys: © Maanmittauslaitos, Topographic Database, CC BY 4.0",
    "Footprints: © OpenStreetMap contributors, ODbL",
  ],
  buildings,
});
mkdirSync(join(ROOT, "data/world"), { recursive: true });
writeFileSync(join(ROOT, "data/world/building-heights.json"), `${JSON.stringify(file, null, 1)}\n`);

// Report: match rate and storeys spread.
const matched = buildings.filter((b) => b.source === "mml");
const spread = (rows: typeof buildings) =>
  Object.entries(Object.groupBy(rows, (b) => String(b.storeys))).map(
    ([k, v]) => `${k}: ${v?.length ?? 0}`,
  );
console.log(`MML buildings in bbox: ${mml.length}; OSM buildings: ${buildings.length}`);
console.log(
  `Matched: ${matched.length} (${Math.round((100 * matched.length) / buildings.length)} %)`,
);
console.log(`Storeys (all): ${spread(buildings).join(", ")}`);
console.log(`Storeys (mml): ${spread(matched).join(", ")}`);
console.log(
  `MML class: 1-2: ${matched.filter((b) => b.mmlStoreyClass === "1-2").length}, 3+: ${matched.filter((b) => b.mmlStoreyClass === "3+").length}`,
);
