import { Schema } from "effect";
import { SourceUrl } from "./source.ts";

/**
 * When a building was built or was gone, for the 3D world's historic mode ("what stood here in
 * 1900?", #123). Only a year the page states: never a guess, never a year inferred from another one.
 */
export const BuildingYear = Schema.Struct({
  year: Schema.Int,
  /** "omkring", "ca", "1830-talet" and the like: the year is approximate. */
  circa: Schema.optionalKey(Schema.Boolean),
  /** What the page says happened, in our own words (Swedish, a few words), e.g. "revs efter branden". */
  evidence: Schema.NonEmptyString,
});
export type BuildingYear = typeof BuildingYear.Type;

/**
 * The two optional fields, spread into a place struct (`...BuildingYearFields`). Spreading plain
 * fields keeps `PlaceMention` a plain `Schema.Struct`, so `mapFields` on it still works.
 */
export const BuildingYearFields = {
  /** The year the building was built (or its first stated building, if it was rebuilt). */
  built: Schema.optionalKey(BuildingYear),
  /** The year it was torn down, burnt down for good or moved away from the spot. */
  demolished: Schema.optionalKey(BuildingYear),
};

/**
 * A filter (like Zod's `.refine()`) for any struct with these fields: a building can't be gone
 * before it was built. `makeFilter` returns `true` or the error message.
 */
export const builtBeforeDemolished = Schema.makeFilter<{
  built?: BuildingYear;
  demolished?: BuildingYear;
}>(
  (d) =>
    d.built === undefined ||
    d.demolished === undefined ||
    d.demolished.year >= d.built.year ||
    "demolished.year must not be before built.year",
);

/** One page's statement about when a place was built or was gone. */
export const BuildingClaim = Schema.Struct({
  field: Schema.Literals(["built", "demolished"]),
  ...BuildingYear.fields,
  sourceUrl: SourceUrl,
});
export type BuildingClaim = typeof BuildingClaim.Type;

/** The claim chosen as the answer. Its evidence text stays in `claims`. */
const BuildingAnswer = Schema.Struct({
  year: Schema.Int,
  circa: Schema.optionalKey(Schema.Boolean),
  sourceUrl: SourceUrl,
});

/**
 * All claims about one place and the one answer per field (rule: docs/places.md). Unlike a single
 * page's years, `demolished` may be before `built` here: pages can disagree.
 */
export const PlaceBuildingYears = Schema.Struct({
  claims: Schema.Array(BuildingClaim).check(Schema.isMinLength(1)),
  built: Schema.optionalKey(BuildingAnswer),
  demolished: Schema.optionalKey(BuildingAnswer),
  /** True when the claims for one field are more than 5 years apart. */
  conflict: Schema.Boolean,
});
export type PlaceBuildingYears = typeof PlaceBuildingYears.Type;
