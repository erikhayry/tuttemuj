// Building heights for the 3D world (data/world/building-heights.json, see docs/3d-world.md).
// One row per OSM building in the town-centre bbox. Storeys come from the MML Topographic
// Database (© Maanmittauslaitos, CC BY 4.0) when an MML footprint overlaps the OSM one,
// otherwise from a default by OSM building type.
import { Schema } from "effect";

/** Where `storeys` comes from. */
export const BuildingHeightSource = Schema.Literals([
  /** An overlapping MML building with a known storey class. */
  "mml",
  /** No usable MML match: a default by the OSM `building` tag. */
  "default",
]);

/** MML `kerrosluku` class: 1 = "1–2 storeys", 2 = "3 or more". 0 (undefined) is not stored. */
export const MmlStoreyClass = Schema.Literals(["1-2", "3+"]);

export const BuildingHeight = Schema.Struct({
  /** OSM way id, e.g. 123 for https://www.openstreetmap.org/way/123. */
  osmWayId: Schema.Int,
  /** OSM `building` tag value (e.g. "house", "yes"). */
  osmBuilding: Schema.String,
  /** Whole storeys for the renderer (our rule, see docs/3d-world.md). */
  storeys: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10 })),
  source: BuildingHeightSource,
  /** Share of the OSM footprint covered by the best MML footprint, 0–1 (0 = no match). */
  overlap: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
  /** The matched MML building's `gid`, when there is a match. */
  mmlGid: Schema.optionalKey(Schema.String),
  /** The MML storey class, when the match has one. */
  mmlStoreyClass: Schema.optionalKey(MmlStoreyClass),
  /** MML `kayttotarkoitus` (1 residential, 2 commercial/public, 3 holiday, 4 industrial,
   * 5 church-related, 6 other, 8 church). */
  mmlUse: Schema.optionalKey(Schema.Int),
});
export type BuildingHeight = typeof BuildingHeight.Type;

export const BuildingHeightsFile = Schema.Struct({
  /** ISO date the file was built. */
  builtAt: Schema.String,
  /** [south, west, north, east] in WGS84 degrees. */
  bbox: Schema.Tuple([Schema.Number, Schema.Number, Schema.Number, Schema.Number]),
  /** MML map sheet(s) read, e.g. "Q3331R". */
  mmlSheets: Schema.Array(Schema.String),
  attribution: Schema.Array(Schema.String),
  buildings: Schema.Array(BuildingHeight),
});
export type BuildingHeightsFile = typeof BuildingHeightsFile.Type;
