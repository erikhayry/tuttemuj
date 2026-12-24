// Building years for the 3D world's historic mode (apps/world, #171): which grid building was built
// when, joined from data/entities/places.json via data/sources/place-osm.json. Rebuilt offline by
// `pnpm --filter @tuttemuj/world build-history`; read by apps/world/src/history/.
import { Schema } from "effect";
import { SourceUrl } from "./source.ts";

/** One grid building whose place has a built year. */
export const WorldBuildingYear = Schema.Struct({
  /** Building number in grid.json (`building` run-lengths), 1-based. */
  building: Schema.Int.check(Schema.isGreaterThan(0)),
  osmWay: Schema.Int,
  /** `PlaceEntity.id`, and its name for the legend and debugging. */
  placeId: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  /** The place's chosen built year (`buildingYears.built`). */
  built: Schema.Int,
  circa: Schema.optionalKey(Schema.Boolean),
  /** The page that states the year. */
  sourceUrl: SourceUrl,
});
export type WorldBuildingYear = typeof WorldBuildingYear.Type;

/** apps/world/data/history.json */
export const WorldHistory = Schema.Struct({
  buildings: Schema.Array(WorldBuildingYear),
  /**
   * Places with a `demolished` year whose link points at a footprint OSM still has. A footprint
   * OSM maps today is standing today, so the year belongs to an older building on the spot: it is
   * listed here and not used to hide the box.
   */
  demolishedNotUsed: Schema.Array(Schema.Struct({ placeId: Schema.String, year: Schema.Int })),
});
export type WorldHistory = typeof WorldHistory.Type;
