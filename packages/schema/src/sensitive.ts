// Sensitive events (#210): violent deaths, executions, suicides, fatal accidents and war crimes.
// Gamification never turns them into gems, badges or quiz questions; the v1 buttons still show them.
import { Schema } from "effect";
import { SourceUrl } from "./source.ts";

export const SensitiveCategory = Schema.Literals([
  "killing",
  "execution",
  "suicide",
  "accident",
  "war",
]);
export type SensitiveCategory = typeof SensitiveCategory.Type;

/** One hand-picked case. Without `title` it covers the whole page. */
export const SensitiveEntry = Schema.Struct({
  sourceUrl: SourceUrl,
  /** An event title, exactly as in the page file. */
  title: Schema.optionalKey(Schema.NonEmptyString),
  /** Our own words, never page text. */
  reason: Schema.NonEmptyString,
});
export type SensitiveEntry = typeof SensitiveEntry.Type;

/** data/sources/sensitive-events.json: corrections to the word rules. */
export const SensitiveEventsFile = Schema.Struct({
  /** Sensitive although no rule matches. */
  include: Schema.Array(SensitiveEntry),
  /** Not sensitive although a rule matches. */
  exclude: Schema.Array(SensitiveEntry),
});
export type SensitiveEventsFile = typeof SensitiveEventsFile.Type;
