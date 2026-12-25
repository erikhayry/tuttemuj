// Named viewpoints (#219): standard spots where photographers stood again and again, e.g. the
// classic church-and-bridge postcard views. Hand-kept in data/sources/viewpoints.json, each one
// placed at the middle of the image-scene camera points that cluster there.
import { Schema } from "effect";
import { GeoPoint } from "./gazetteer.ts";

export const Viewpoint = Schema.Struct({
  /** Stable kebab-case id, e.g. `storbron-sydvast`. */
  id: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(-[a-z0-9]+)*$/)),
  /** Short Swedish name of our own for the spot, e.g. "Västra stranden sydväst om Storbron". */
  name: Schema.NonEmptyString.check(Schema.isMaxLength(80)),
  /** Where to stand: the middle of the camera points that cluster here. */
  location: GeoPoint,
  /** Compass direction of the classic view: 0 north, 90 east. */
  bearing: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 359 })),
  /** A camera point within this many metres (and `bearingTolerance`) belongs to the spot. */
  radiusM: Schema.Int.check(Schema.isBetween({ minimum: 5, maximum: 200 })),
  bearingTolerance: Schema.Int.check(Schema.isBetween({ minimum: 5, maximum: 90 })),
  /** Gazetteer names the view shows (data/gazetteer.json). */
  shows: Schema.NonEmptyArray(Schema.NonEmptyString),
  /** Our own words: how the spot was found. Never page text. */
  evidence: Schema.NonEmptyString.check(Schema.isMaxLength(300)),
});
export type Viewpoint = typeof Viewpoint.Type;

/** data/sources/viewpoints.json. */
export const Viewpoints = Schema.Array(Viewpoint);
