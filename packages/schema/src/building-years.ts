import { Schema } from "effect";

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
