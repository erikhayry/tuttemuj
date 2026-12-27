import { Schema } from "effect";
import { SourceUrl } from "./source.ts";

/** The five checks of `data:audit` (#296). */
export const AuditCheck = Schema.Literals(["sources", "dates", "places", "people", "scenes"]);
export type AuditCheck = typeof AuditCheck.Type;

/**
 * One thing `data:audit` found in data/. An `error` fails CI (a fact without a crawled source, a
 * place outside the area or two places on one point); a `warning` is listed for the owner to decide.
 */
export const AuditFinding = Schema.Struct({
  check: AuditCheck,
  severity: Schema.Literals(["error", "warning"]),
  /** Short machine-friendly kind, e.g. "not-crawled", used to count findings. */
  kind: Schema.NonEmptyString,
  /** What is wrong, in our own words (never page text). */
  detail: Schema.NonEmptyString,
  /** The page or file the finding is about. */
  where: Schema.optionalKey(Schema.String),
});
export type AuditFinding = typeof AuditFinding.Type;

/**
 * An event year that is not written on the page but follows from it alone (data/sources/date-reviews.json,
 * #300): "följande år" after a stated year, an age after a stated birth year, "i fjol" in a dated
 * article. `data:audit` no longer flags it. A year from outside knowledge never goes here: it is removed.
 */
export const DateReview = Schema.Struct({
  sourceUrl: SourceUrl,
  /** The event's title, as in the page file. */
  event: Schema.NonEmptyString,
  year: Schema.Int,
  /** How the year follows from the page, in our own words (never page text). */
  note: Schema.NonEmptyString,
});
export type DateReview = typeof DateReview.Type;

/**
 * Two people that `data:audit` flags as maybe the same, checked by hand and found to be different
 * (data/sources/person-not-same.json, #306). The audit no longer flags the pair. `Schema.Tuple` is a
 * fixed-length array: exactly two person ids from data/entities/people.json.
 */
export const PersonNotSame = Schema.Struct({
  ids: Schema.Tuple([Schema.NonEmptyString, Schema.NonEmptyString]),
  /** Why they are two people, in our own words (never page text). */
  note: Schema.NonEmptyString,
});
export type PersonNotSame = typeof PersonNotSame.Type;
