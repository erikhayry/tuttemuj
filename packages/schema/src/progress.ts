// The visitor's own progress in the gamification layer (docs/gamification.md, "Data model").
// Kept in the browser's local storage only and never sent anywhere: it holds place ids, page
// URLs, gem ids and dates, never a position.
import { Effect, Schema } from "effect";
import { ButtonId } from "./buttons.ts";
import { SourceUrl } from "./source.ts";

/** The local storage key. A new `version` gets a new key, so an old object is never misread. */
export const PROGRESS_STORAGE_KEY = "tuttemuj.progress.v1";

/** A day on the visitor's own clock, `2026-12-25`. */
export const IsoDate = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/));
export type IsoDate = typeof IsoDate.Type;

// A field that may be missing in an object saved by an older app decodes to its empty value, so
// adding a field never throws away what the visitor collected. Like Zod's `.default([])`, but the
// default is an Effect.
const list = <S extends Schema.Top>(item: S) =>
  Schema.Array(item).pipe(Schema.withDecodingDefaultKey(Effect.succeed([])));
// Keys are plain strings: a Record keyed by a list of literals would demand every key.
const dates = Schema.Record(Schema.String, IsoDate).pipe(
  Schema.withDecodingDefaultKey(Effect.succeed({})),
);
const lists = Schema.Record(Schema.String, Schema.Array(Schema.String)).pipe(
  Schema.withDecodingDefaultKey(Effect.succeed({})),
);

export const Progress = Schema.Struct({
  version: Schema.Literal(1),
  /** placeId → the first day the visitor stood within 50 m of it. */
  visits: dates,
  /** The buttons the visitor has opened at least once. */
  buttonsUsed: list(ButtonId),
  /** buttonId → the places whose answers the visitor has seen with that button. */
  answerPlaces: lists,
  /** buttonId → the answers seen (an image URL, an event id or a page URL). */
  answerItems: lists,
  /** Pages on nykarlebyvyer.nu the visitor opened from the app. Theme badges count these. */
  sourcesOpened: list(SourceUrl),
  /** Centuries (1600, 1700…) of the dated events the visitor has seen. */
  centuriesOpened: list(Schema.Int),
  /** Days on which "Hände på dagens datum" had something to show. */
  onThisDayDays: list(IsoDate),
  /** Named viewpoints (data/sources/viewpoints.json) the visitor stood at. */
  viewpoints: list(Schema.String),
  /** Images whose camera point (where the photographer stood) the visitor stood at, by image URL. */
  cameraSpots: list(SourceUrl),
  /** gemId → the day it was found. */
  gemsFound: dates,
  /** badgeId → the day it was earned. */
  badges: dates,
  /** Days with at least one opened answer, for the streak. The last 60 are kept. */
  activeDays: list(IsoDate),
});
export type Progress = typeof Progress.Type;

export const emptyProgress = (): Progress => ({
  version: 1,
  visits: {},
  buttonsUsed: [],
  answerPlaces: {},
  answerItems: {},
  sourcesOpened: [],
  centuriesOpened: [],
  onThisDayDays: [],
  viewpoints: [],
  cameraSpots: [],
  gemsFound: {},
  badges: {},
  activeDays: [],
});

/** The local storage key of the visitor's settings. */
export const SETTINGS_STORAGE_KEY = "tuttemuj.settings.v1";

/** The visitor's settings, kept on this device like the progress. */
export const Settings = Schema.Struct({
  version: Schema.Literal(1),
  /** "Visa märken och pärlor": the star, the gem hint, the ribbons and the toasts. On by default. */
  showGame: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
});
export type Settings = typeof Settings.Type;

export const defaultSettings = (): Settings => ({ version: 1, showGame: true });
