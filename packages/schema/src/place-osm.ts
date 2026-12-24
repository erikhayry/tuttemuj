// Which OpenStreetMap object is which place (data/sources/place-osm.json), so the 3D world and the
// voxel models know which building footprint belongs to which place entity. Rebuilt by
// `pnpm --filter @tuttemuj/crawler places:osm-link` from one Overpass query; only clear matches are linked, the rest say why not.
import { Schema } from "effect";
import { GeoPoint } from "./gazetteer.ts";
import { IsoDateTime } from "./source.ts";

/** How the OSM object was chosen. */
export const PlaceOsmMatch = Schema.Literals([
  /** The OSM name (or old/alt name) equals the place name or one of its aliases. */
  "name",
  /** A building footprint contains the place's point. */
  "contains-point",
  /** The nearest building is at most 15 m from the point, and the next one is clearly farther. */
  "nearest-building",
  /** Chosen by a person when the rules above cannot decide; the link also has `manual: true`. */
  "by-hand",
]);
export type PlaceOsmMatch = typeof PlaceOsmMatch.Type;

const Evidence = Schema.NonEmptyString.check(Schema.isMaxLength(300));

/** One place linked to one OSM way or relation. */
export const PlaceOsmLink = Schema.Struct({
  /** `PlaceEntity.id` in data/entities/places.json. */
  placeId: Schema.NonEmptyString,
  placeName: Schema.NonEmptyString,
  osmType: Schema.Literals(["way", "relation"]),
  osmId: Schema.Int.check(Schema.isGreaterThan(0)),
  match: PlaceOsmMatch,
  /** Metres from the place's point to the footprint edge (0 when inside). */
  distanceM: Schema.Number.check(Schema.isGreaterThanOrEqualTo(0)),
  /** Why this object, in our own words. */
  evidence: Evidence,
  /** Set by hand: `places:osm-link` keeps the link as it is instead of matching again. */
  manual: Schema.optionalKey(Schema.Literal(true)),
  /**
   * The centroid of the footprint, worked out by `place-osm:centres` (#208). Camera points use it
   * instead of the place's own point, which is often rough (#131).
   */
  centre: Schema.optionalKey(GeoPoint),
});
export type PlaceOsmLink = typeof PlaceOsmLink.Type;

/** A place that was looked at and left unlinked. */
export const PlaceOsmSkip = Schema.Struct({
  placeId: Schema.NonEmptyString,
  placeName: Schema.NonEmptyString,
  reason: Evidence,
});
export type PlaceOsmSkip = typeof PlaceOsmSkip.Type;

export const PlaceOsmFile = Schema.Struct({
  generatedAt: IsoDateTime,
  /** `osm3s.timestamp_osm_base` of the Overpass answer the matches come from. */
  osmTimestamp: IsoDateTime,
  linked: Schema.Array(PlaceOsmLink),
  notLinked: Schema.Array(PlaceOsmSkip),
});
export type PlaceOsmFile = typeof PlaceOsmFile.Type;
