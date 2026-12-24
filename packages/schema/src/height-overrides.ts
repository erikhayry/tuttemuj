// Our own heights for landmarks in the 3D world (data/world/height-overrides.json, #130).
// They win over MML storeys and OSM defaults (docs/3d-world.md, section 3, step 4).
// An entry either raises an OSM building (`osmWayId`) or adds a square block where OSM has
// no footprint (`center` + `sizeM`), e.g. the water tower.
import { Schema } from "effect";
import { GeoPoint } from "./gazetteer.ts";
import { SourceUrl } from "./source.ts";

export const HeightOverride = Schema.Struct({
  slug: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  /** Raise this OSM building. */
  osmWayId: Schema.optionalKey(Schema.Int),
  /** Or add a square block here (no OSM footprint). */
  center: Schema.optionalKey(GeoPoint),
  /** Side of the square block, in metres. */
  sizeM: Schema.optionalKey(Schema.Number),
  /** Whole storeys of 3 m. */
  storeys: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 15 })),
  /** True when the number is our guess, for the owner to check. */
  estimate: Schema.Boolean,
  /** Why, in our own short words. */
  note: Schema.String,
  sourceUrl: Schema.optionalKey(SourceUrl),
});
export type HeightOverride = typeof HeightOverride.Type;

export const HeightOverridesFile = Schema.Struct({
  overrides: Schema.Array(HeightOverride),
});
export type HeightOverridesFile = typeof HeightOverridesFile.Type;
