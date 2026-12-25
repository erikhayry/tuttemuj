import { ButtonId, IsoDate, Progress, Settings } from "@tuttemuj/schema";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Spot } from "./api/services/Api.ts";

// MODEL
// Only what the visitor did and what the browser told us lives here: the position, the open
// button and the visitor's own progress (badges, visits), which this app owns. The buttons and results come from the API through queries (see definition.ts), and the
// runtime keeps those in its cache, never in the Model, so there is no copy to keep in sync.

/** Why the position failed. An id, not text: the view turns it into a message in the user's language. */
export const LocateError = Schema.Literals(["denied", "unavailable"]);

// `UiSchema.TaggedEnum` is a union of tagged structs with a constructor and `match` for each case.
// Like Foldkit's AsyncData, the position is one value that cannot be in two states at once.
export const Location = UiSchema.TaggedEnum({
  Idle: {},
  Locating: {},
  Located: { position: Spot },
  Failed: { reason: LocateError },
});
export type Location = typeof Location.Type;

/** The screens: the main flow (position, buttons, results), Min samling or the settings. */
export const Screen = Schema.Literals(["main", "collection", "settings"]);

/** What the settings screen last did, shown as a short line. Import and clear are the only ones. */
export const SettingsNote = Schema.Literals(["none", "imported", "importFailed", "cleared"]);
export type SettingsNote = typeof SettingsNote.Type;
/** The three parts of Min samling, shown as tabs. */
export const CollectionTab = Schema.Literals(["places", "gems", "badges"]);
export type CollectionTab = typeof CollectionTab.Type;

export const AppModel = Schema.Struct({
  lang: Schema.Literals(["sv", "fi", "en"]),
  location: Location,
  /** The button the visitor opened, if any. */
  selected: Schema.NullOr(ButtonId),
  screen: Screen,
  collectionTab: CollectionTab,
  /** What the visitor collected. Saved to local storage after every change. */
  progress: Progress,
  /** The day on the visitor's clock, for the dates in `progress` and the streak. */
  today: IsoDate,
  /** Saved to local storage after every change, like `progress`. */
  settings: Settings,
  /** The "Rensa min samling?" dialog is open. */
  confirmingClear: Schema.Boolean,
  settingsNote: SettingsNote,
});
export type AppModel = typeof AppModel.Type;

// PROPS
// Seeds read once in `init` (the guide's `initial*` naming): main.ts reads local storage and the
// clock, so `init` stays pure. Later changes live in the Model.
export const AppProps = Schema.Struct({
  initialProgress: Progress,
  initialSettings: Settings,
  today: IsoDate,
});
export type AppProps = typeof AppProps.Type;

// INIT

export const init = ($: { readonly props: AppProps }): AppModel => ({
  lang: "sv",
  location: Location.Idle(),
  selected: null,
  screen: "main",
  collectionTab: "badges",
  progress: $.props.initialProgress,
  today: $.props.today,
  settings: $.props.initialSettings,
  confirmingClear: false,
  settingsNote: "none",
});
