import { Schema } from "effect";
import { SourceUrl } from "./source.ts";
import { ModelYears } from "./voxel-model.ts";

/**
 * Types for the retro block world prototype (apps/world, #105).
 * The OSM-derived files are a derived database under ODbL: "© OpenStreetMap contributors".
 */

/** A lat/lng box, south-west to north-east. */
export const WorldBbox = Schema.Struct({
  south: Schema.Number,
  west: Schema.Number,
  north: Schema.Number,
  east: Schema.Number,
});
export type WorldBbox = typeof WorldBbox.Type;

/** One OSM way or relation member ring, trimmed to the tags the world uses. */
export const OsmFeature = Schema.Struct({
  id: Schema.Number,
  tags: Schema.Record(Schema.String, Schema.String),
  /** Outer rings as [lat, lng] pairs. A way has one; a multipolygon may have several. */
  rings: Schema.Array(Schema.Array(Schema.Tuple([Schema.Number, Schema.Number]))),
});
export type OsmFeature = typeof OsmFeature.Type;

/** apps/world/data/osm-centre.json */
export const OsmCentre = Schema.Struct({
  attribution: Schema.Literal("© OpenStreetMap contributors"),
  fetchedAt: Schema.String,
  bbox: WorldBbox,
  features: Schema.Array(OsmFeature),
});
export type OsmCentre = typeof OsmCentre.Type;

/** Ground type per cell; the index is what the grid stores. */
export const GroundTypes = [
  "grass",
  "road",
  "path",
  "water",
  "building",
  "sand",
  "forest",
] as const;
export const GroundType = Schema.Literals(GroundTypes);
export type GroundType = typeof GroundType.Type;

/** A located place drawn as a marker, in grid metres from the bbox's south-west corner. */
export const WorldMarker = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  x: Schema.Number,
  y: Schema.Number,
  /** The place's main page (PlaceEntity.mainPage), which the marker links to. */
  sourceUrl: SourceUrl,
  /** How many pages mention the place. The viewer shows the most-mentioned first when zoomed out. */
  pages: Schema.Int.check(Schema.isGreaterThan(0)),
});
export type WorldMarker = typeof WorldMarker.Type;

/**
 * Where a voxel model (apps/world/public/models) sits in the world. build-grid copies it from
 * public/models/index.json and projects the origin with the world's own projection.
 */
export const WorldModel = Schema.Struct({
  slug: Schema.String,
  /** File name under public/models/. */
  file: Schema.String,
  /** Grid metres (east, north) of the model's origin, from the bbox's south-west corner. */
  x: Schema.Number,
  y: Schema.Number,
  /** Radians: turn the model's local frame by this to get east/north (packages/voxel). */
  angle: Schema.Number,
  voxelSize: Schema.Number,
  /** Voxel (x, y) of the origin inside the model. */
  originCell: Schema.Tuple([Schema.Number, Schema.Number]),
  /** Building numbers (as in `building`) whose boxes the model replaces. */
  buildings: Schema.Array(Schema.Number),
  /** OSM way of the footprint, so historic mode can join the place's building years (#171). */
  osmWay: Schema.optionalKey(Schema.Int),
  /** A gone building: drawn only within `years`, and its footprint's box only after `years.gone`. */
  historic: Schema.optionalKey(Schema.Boolean),
  years: Schema.optionalKey(ModelYears),
});
export type WorldModel = typeof WorldModel.Type;

/** apps/world/data/grid.json: the rasterised town, cells row by row from the south-west. */
export const WorldGrid = Schema.Struct({
  attribution: Schema.String,
  cellSize: Schema.Number,
  width: Schema.Number,
  height: Schema.Number,
  /** Run-length pairs [groundIndex, count] over all cells. */
  ground: Schema.Array(Schema.Tuple([Schema.Number, Schema.Number])),
  /** Run-length pairs [buildingNumber, count]; 0 = no building, n = the nth building (1-based). */
  building: Schema.Array(Schema.Tuple([Schema.Number, Schema.Number])),
  /** Run-length pairs [heightInStoreys, count]; 0 = no building. */
  storeys: Schema.Array(Schema.Tuple([Schema.Number, Schema.Number])),
  markers: Schema.Array(WorldMarker),
  /** Voxel models drawn in place of their buildings' boxes (#130). */
  models: Schema.Array(WorldModel),
});
export type WorldGrid = typeof WorldGrid.Type;
