import { Schema } from "effect";
import { PlaceBuildingYears } from "./building-years.ts";
import { ArrayWithDefault } from "./defaults.ts";
import { GazetteerKind, GeoPoint } from "./gazetteer.ts";
import { PlaceExtent } from "./place-extent.ts";
import { SourceUrl } from "./source.ts";

/**
 * One real-world place, merged across pages and gazetteer entries (data/entities/places.json).
 * Contains only derived facts and links, never page text.
 */
export const PlaceEntity = Schema.Struct({
  /** Stable slug of the canonical name, e.g. "storbron". Suffixed "-2" on a clash. */
  id: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(-[a-z0-9]+)*$/)),
  name: Schema.NonEmptyString,
  kind: GazetteerKind,
  /** Only when set by hand; `placeExtent` gives the one to use. */
  extent: Schema.optionalKey(PlaceExtent),
  /** Other names for the same place: gazetteer alternates, merged entries and names seen on pages. */
  aliases: ArrayWithDefault(Schema.String),
  location: Schema.optionalKey(GeoPoint),
  /** Gazetteer entries this place is built from. Empty when the place only exists on pages. */
  gazetteerNames: ArrayWithDefault(Schema.String),
  /** Every page that mentions the place. */
  pages: Schema.Array(SourceUrl).check(Schema.isMinLength(1)),
  /** Built and demolished years gathered from those pages (#142). Missing: no page states one. */
  buildingYears: Schema.optionalKey(PlaceBuildingYears),
  /**
   * The one page most about this place (title names it, most facts, not a map or list page).
   * What a place card links to. Set by `entities:build`; one of `pages`.
   */
  mainPage: Schema.optionalKey(SourceUrl),
});
export type PlaceEntity = typeof PlaceEntity.Type;

/** A suspected duplicate or ambiguity that was not merged automatically (data/entities/places-review.json). */
export const PlaceReview = Schema.Struct({
  reason: Schema.Literals([
    /** Different places sit on exactly the same point. */
    "same-coordinates",
    /** One page mention matched several places by its names. */
    "mention-matches-several",
  ]),
  ids: Schema.Array(Schema.String).check(Schema.isMinLength(2)),
  detail: Schema.String,
});
export type PlaceReview = typeof PlaceReview.Type;

/** A hand-confirmed merge (data/sources/place-merges.json): all these names are one place. */
export const PlaceMerge = Schema.Struct({
  names: Schema.Array(Schema.NonEmptyString).check(Schema.isMinLength(2)),
  note: Schema.optionalKey(Schema.String),
});
export type PlaceMerge = typeof PlaceMerge.Type;

/**
 * A generic place name (data/sources/generic-place-names.json), e.g. "kyrkan" or "mejeriet".
 * As a mention's alternate name it is ignored when the mention's own name already matches a
 * place, so "Kovjoki mejeri" (alternate "mejeriet") does not also join the town's dairy.
 */
export const GenericPlaceName = Schema.Struct({
  name: Schema.NonEmptyString,
  note: Schema.optionalKey(Schema.String),
});
export type GenericPlaceName = typeof GenericPlaceName.Type;

/**
 * A per-page exclusion (data/sources/place-exclusions.json): on this page, no mention joins the
 * place with this gazetteer name (or it joins `moveTo` instead). For one-page mistakes that a name rule can't catch, e.g. a
 * bare "tullhuset" that means another customs house than the museum.
 */
export const PlaceExclusion = Schema.Struct({
  pageUrl: SourceUrl,
  /** A gazetteer name of the place to leave out; any name of a merged place works. */
  placeName: Schema.NonEmptyString,
  /**
   * A gazetteer name of the place the page means instead. Optional, like Zod's `.optional()`:
   * without it the link is only removed.
   */
  moveTo: Schema.optionalKey(Schema.NonEmptyString),
  /** Our own short words on why, in English. */
  reason: Schema.NonEmptyString,
});
export type PlaceExclusion = typeof PlaceExclusion.Type;
