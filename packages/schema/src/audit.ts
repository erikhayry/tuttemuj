import { Schema } from "effect";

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
