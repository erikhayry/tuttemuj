import { Schema } from "effect";
import { HistoricalDate } from "./entities.ts";
import { IsoDateTime, SourceUrl } from "./source.ts";

/** What the pages disagree on: the date, or what happened (e.g. did the town hall burn?). */
export const EventConflictAbout = Schema.Literals(["date", "what"]);
export type EventConflictAbout = typeof EventConflictAbout.Type;

/**
 * One page's version of the event. A date conflict has `date`; a "what" conflict has `claim`.
 * Every version lists the pages that state it, so the app can link each one.
 */
export const EventConflictVersion = Schema.Struct({
  date: Schema.optionalKey(HistoricalDate),
  /** Our own short Swedish words for what these pages say. Never page text. */
  claim: Schema.optionalKey(Schema.NonEmptyString),
  sourceUrls: Schema.Array(SourceUrl).check(Schema.isMinLength(1)),
});
export type EventConflictVersion = typeof EventConflictVersion.Type;

/**
 * An event that two or more pages tell differently (data/derived/event-conflicts.json, #154).
 * The app must show every version with its links and never pick one as fact, e.g.
 * "12 eller 13 januari 1858 – källorna säger olika".
 */
export const EventConflict = Schema.Struct({
  /** Stable kebab-case id, e.g. "stadsbranden-1858-datum". */
  id: Schema.NonEmptyString,
  /** Our own short Swedish name for the event. */
  title: Schema.NonEmptyString,
  about: EventConflictAbout,
  /**
   * True when the two main dates are the two sides of one night ("natten mellan 12 och 13
   * januari"). The app can then say "natten mellan …" instead of "… eller …".
   */
  overnight: Schema.Boolean,
  /** Place entity ids (data/entities/places.json). */
  placeIds: Schema.Array(Schema.String),
  /** Person entity ids (data/entities/people.json). */
  personIds: Schema.Array(Schema.String),
  // Effect: `.check(Schema.isMinLength(2))` is like Zod's `.min(2)` on an array.
  versions: Schema.Array(EventConflictVersion).check(Schema.isMinLength(2)),
});
export type EventConflict = typeof EventConflict.Type;

export const EventConflicts = Schema.Struct({
  /** When a person last checked the list by hand against the page files. */
  reviewedAt: IsoDateTime,
  conflicts: Schema.Array(EventConflict),
});
export type EventConflicts = typeof EventConflicts.Type;
