import { Schema } from "effect";
import { ArrayWithDefault } from "./defaults.ts";
import { SourceUrl } from "./source.ts";

/**
 * One real person, merged across pages (data/entities/people.json), like `PlaceEntity` for places.
 * Contains only derived facts and links, never page text.
 */
export const PersonEntity = Schema.Struct({
  /** Stable slug of the canonical name, e.g. "mikael-lybeck". A year is added when one name is several people. */
  id: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(-[a-z0-9]+)*$/)),
  name: Schema.NonEmptyString,
  /** Other names for the same person seen on pages, e.g. "J. A. Lybeck" for "Johan Adolf Lybeck". */
  aliases: ArrayWithDefault(Schema.String),
  birthYear: Schema.optionalKey(Schema.Int),
  deathYear: Schema.optionalKey(Schema.Int),
  /** Every role the pages give, e.g. "rådman", "skeppsbyggare". */
  roles: ArrayWithDefault(Schema.String),
  /** Every page that mentions the person. */
  pages: Schema.Array(SourceUrl).check(Schema.isMinLength(1)),
});
export type PersonEntity = typeof PersonEntity.Type;

/** A suspected duplicate that was not merged automatically (data/entities/people-review.json). */
export const PersonReview = Schema.Struct({
  reason: Schema.Literals([
    /** A name with initials ("J. A. Lybeck") fits one or more spelled-out names. */
    "initials-match",
    /** The same name is used with different birth or death years, so it was split by years. */
    "same-name-different-years",
  ]),
  ids: Schema.Array(Schema.String).check(Schema.isMinLength(2)),
  detail: Schema.String,
});
export type PersonReview = typeof PersonReview.Type;

/**
 * A hand-confirmed merge (data/sources/person-merges.json): all these names are one person.
 * When a name is split by years, pick one with "(f. 1838)" or "(d. 1899)" after the name.
 */
export const PersonMerge = Schema.Struct({
  names: Schema.Array(Schema.NonEmptyString).check(Schema.isMinLength(2)),
  note: Schema.optionalKey(Schema.String),
});
export type PersonMerge = typeof PersonMerge.Type;
