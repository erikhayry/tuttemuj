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
   * Case-insensitive regex on an event title: which events in the version years are this one.
   * `game:build` asks no question about them (#181).
   */
  titlePattern: Schema.NonEmptyString,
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

/** Which field of the date the pages disagree on (candidates only). */
export const ConflictField = Schema.Literals(["year", "month", "day"]);
export type ConflictField = typeof ConflictField.Type;

/**
 * A group of events that may be told differently, written by `events:conflict-candidates` to
 * .cache/event-conflicts/candidates.json (#168). Only a lead for a person to review: never shown
 * to users. Each page group (data/entities/page-groups.json) counts once, via its primary URL.
 */
export const EventConflictCandidate = Schema.Struct({
  rank: Schema.Int,
  /** Event type from the title words, e.g. "fire", "built". */
  type: Schema.String,
  /** Place or person entity ids the events share, or "town" for the town fire bucket. */
  subjects: Schema.Array(Schema.String),
  field: ConflictField,
  /** Number of distinct page groups in the candidate. */
  pages: Schema.Int,
  versions: Schema.Array(
    Schema.Struct({
      /** e.g. "1858-01-12" or "1858". */
      date: Schema.String,
      /** Our event titles, so a reviewer sees what was matched. Extracted titles, not page text. */
      titles: Schema.Array(Schema.String),
      sourceUrls: Schema.Array(SourceUrl).check(Schema.isMinLength(1)),
    }),
  ).check(Schema.isMinLength(2)),
});
export type EventConflictCandidate = typeof EventConflictCandidate.Type;

export const EventConflictCandidates = Schema.Struct({
  builtAt: IsoDateTime,
  /** Events used, groups flagged, and groups dropped by the build-stage rule. */
  counts: Schema.Struct({ events: Schema.Int, flagged: Schema.Int, stages: Schema.Int }),
  candidates: Schema.Array(EventConflictCandidate),
  /** Groups the build-stage rule dropped, so a reviewer can check the rule. */
  stageGroups: Schema.Array(EventConflictCandidate),
});
export type EventConflictCandidates = typeof EventConflictCandidates.Type;
