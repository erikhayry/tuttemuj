// A recipe for one pixel-style 3D (voxel) model of a Nykarleby building (data/world/models/<slug>.json).
// `packages/voxel` turns it into a MagicaVoxel .vox file. Only our own facts and numbers live here:
// a footprint from OpenStreetMap (ODbL), sizes, a palette, and the sourceUrls each fact came from.
import { Schema } from "effect";
import { GeoPoint } from "./gazetteer.ts";
import { SourceUrl } from "./source.ts";

/** A colour as "#rrggbb". */
export const HexColor = Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/));
export type HexColor = typeof HexColor.Type;

/**
 * Roof shapes the generator can build on any footprint.
 * - gable: ridge along each wing's long side, vertical gable ends.
 * - hip: slopes up from every wall (works for cross and L plans).
 * - mansard: a gable roof with a steep lower and a flat upper slope ("brutet tak").
 * - flat: no slope.
 */
export const RoofKind = Schema.Literals(["gable", "hip", "mansard", "flat"]);
export type RoofKind = typeof RoofKind.Type;

export const Roof = Schema.Struct({
  kind: RoofKind,
  /** Rise per metre of run (1 = 45°). The mansard's lower slope; its upper slope is a quarter of this. */
  pitch: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 3 })),
  /** Metres the roof overhangs the walls. 0 or 0.5 reads best from above. */
  overhang: Schema.optionalKey(Schema.Number),
});
export type Roof = typeof Roof.Type;

/** A square tower with a pointed spire, e.g. a church's west tower. */
export const Tower = Schema.Struct({
  center: GeoPoint,
  /** Side of the square tower, in metres. */
  size: Schema.Number,
  /** Height of the tower walls from the ground, in metres. */
  height: Schema.Number,
  /** Height of the spire on top of the walls, in metres. */
  spire: Schema.Number,
});
export type Tower = typeof Tower.Type;

export const Palette = Schema.Struct({
  wall: HexColor,
  roof: HexColor,
  /** Corners and the eave line. */
  trim: HexColor,
  window: HexColor,
  door: HexColor,
  /** Tower roof and spire. Defaults to `roof`. */
  spire: Schema.optionalKey(HexColor),
});
export type Palette = typeof Palette.Type;

/** A deck on piers, for `shape: "bridge"`. The footprint is the deck's outline. */
export const BridgeDeck = Schema.Struct({
  /** Top of the deck above the water or ground, in metres. */
  deck: Schema.Number,
  /** Number of spans along the bridge (piers stand between them). */
  spans: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 20 })),
  /** Railing height in metres. */
  railing: Schema.Number,
});
export type BridgeDeck = typeof BridgeDeck.Type;

/**
 * A round water tower for `shape: "waterTower"`: a shaft, a wider tank on top, and a low cap.
 * It stands on the footprint's centre; all sizes are metres.
 */
export const WaterTower = Schema.Struct({
  /** From the ground to the top of the cap. */
  height: Schema.Number.check(Schema.isGreaterThan(0)),
  /** Diameter of the shaft. */
  shaft: Schema.Number.check(Schema.isGreaterThan(0)),
  /** Diameter of the tank. */
  tank: Schema.Number.check(Schema.isGreaterThan(0)),
  /** Height of the tank's wall. */
  tankHeight: Schema.Number.check(Schema.isGreaterThan(0)),
  /** Height of the cap (a low cone) on top of the tank. */
  cap: Schema.Number.check(Schema.isGreaterThanOrEqualTo(0)),
  /** Height of the window band at the top of the tank (a café or a lookout), 0 for none. */
  windows: Schema.optionalKey(Schema.Number.check(Schema.isGreaterThanOrEqualTo(0))),
});
export type WaterTower = typeof WaterTower.Type;

/**
 * One straight wing of a building: a rectangle along the line `from` → `to`, `width` metres across.
 * For a messy OSM outline (the church's blob), a few wings give clean walls and one roof ridge each.
 */
export const Wing = Schema.Struct({
  from: GeoPoint,
  to: GeoPoint,
  width: Schema.Number.check(Schema.isGreaterThan(0)),
  /** Wall height of this wing in metres, e.g. a lower chancel. Defaults to floors × floorHeight. */
  height: Schema.optionalKey(Schema.Number.check(Schema.isGreaterThan(0))),
  /** This wing's own roof. Defaults to the spec's `roof`. */
  roof: Schema.optionalKey(Roof),
});
export type Wing = typeof Wing.Type;

/**
 * One value we had to guess, marked so the owner can check it.
 * `field` names the spec field (e.g. "floors", "palette.roof", "towers[0].height").
 */
export const Guess = Schema.Struct({
  field: Schema.NonEmptyString,
  guess: Schema.Literal(true),
  /** What the guess rests on, in our own short words (an OSM tag, a similar building…). */
  evidence: Schema.optionalKey(Schema.String),
});
export type Guess = typeof Guess.Type;

/** Where one number or colour in the spec came from. */
export const ModelSource = Schema.Struct({
  /** What this source backs, in our own short words, e.g. "yellow walls". */
  fact: Schema.String,
  sourceUrl: Schema.optionalKey(SourceUrl),
  /** For sources off nykarlebyvyer.nu: OpenStreetMap, Wikipedia… */
  url: Schema.optionalKey(Schema.String),
});
export type ModelSource = typeof ModelSource.Type;

/** Years the pages give for a model: when it was built and when it was lost (burned, torn down). */
export const ModelYears = Schema.Struct({
  built: Schema.optionalKey(Schema.Int),
  gone: Schema.optionalKey(Schema.Int),
});
export type ModelYears = typeof ModelYears.Type;

export const VoxelModelSpec = Schema.Struct({
  slug: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  /** The id in data/entities/places.json. */
  placeId: Schema.NonEmptyString,
  /** Metres per voxel. Every model uses the same size so they fit one world. */
  voxelSize: Schema.Literals([0.5, 1]),
  footprint: Schema.Struct({
    /** The OSM way the outline was copied from. */
    osmWay: Schema.optionalKey(Schema.Int),
    /** For a building OSM draws as a point (the water tower): the node the polygon is built around. */
    osmNode: Schema.optionalKey(Schema.Int),
    /**
     * The way's outline, closed (last point = first). Copied from OSM, © OpenStreetMap contributors.
     * For a bridge (a line in OSM) it is a rectangle around the line, built by hand; for a water
     * tower (a point in OSM) a square around the node.
     */
    polygon: Schema.Array(GeoPoint),
    /**
     * Optional: build the plan from these wings instead of the polygon. The polygon still sets the
     * model's turn and origin, so the wings should follow its walls.
     */
    wings: Schema.optionalKey(Schema.Array(Wing)),
  }),
  /** What to build. Defaults to "building" (walls and a roof). */
  shape: Schema.optionalKey(Schema.Literals(["building", "bridge", "waterTower"])),
  /** True when the building is gone; the world can show it as a "then" model. */
  historic: Schema.optionalKey(Schema.Boolean),
  /** Years the pages give: when it was built and when it was lost (burned, torn down). */
  years: Schema.optionalKey(ModelYears),
  floors: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 6 })),
  /** Metres per floor (wall height = floors × floorHeight). */
  floorHeight: Schema.Number,
  roof: Roof,
  /** Square towers with spires (a church's west tower, the two towers of Normen). */
  towers: Schema.optionalKey(Schema.Array(Tower)),
  /** Only for `shape: "bridge"`. */
  bridge: Schema.optionalKey(BridgeDeck),
  /** Only for `shape: "waterTower"`. */
  waterTower: Schema.optionalKey(WaterTower),
  /** Small extra parts the generator knows how to place. */
  parts: Schema.Array(Schema.Literals(["chimney", "door"])),
  palette: Palette,
  /** Every value we had to guess, each marked `guess: true`, so the owner can check them. */
  guesses: Schema.Array(Guess),
  sources: Schema.Array(ModelSource),
});
export type VoxelModelSpec = typeof VoxelModelSpec.Type;

/** One row of apps/world/public/models/index.json: where a built model sits on the map. */
export const VoxelModelIndexEntry = Schema.Struct({
  slug: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  file: Schema.NonEmptyString,
  /**
   * The OSM way the footprint came from; the world hides this building's box.
   * Missing for a building OSM draws as a point (the water tower): there is no box to hide.
   */
  osmWay: Schema.optionalKey(Schema.Int),
  /** Copied from the spec: a gone building, shown only in its years (#171). */
  historic: Schema.optionalKey(Schema.Boolean),
  years: Schema.optionalKey(ModelYears),
  voxelSize: Schema.Number,
  /** [x, y, z] in voxels; z is up. */
  size: Schema.Tuple([Schema.Int, Schema.Int, Schema.Int]),
  /** Lat/lng of the footprint's centroid, the model's local origin. */
  origin: GeoPoint,
  /** Voxel (x, y) of the origin. */
  originCell: Schema.Tuple([Schema.Number, Schema.Number]),
  /** Radians counter-clockwise from east. The model was turned by -angle; turn it back by +angle. */
  angle: Schema.Number,
});
export type VoxelModelIndexEntry = typeof VoxelModelIndexEntry.Type;
