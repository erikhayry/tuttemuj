import { ButtonId } from "@tuttemuj/schema";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Spot } from "./api/services/Api.ts";

// MODEL
// Only what the visitor did and what the browser told us lives here: the position and the open
// button. The buttons and results come from the API through queries (see definition.ts), and the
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

export const AppModel = Schema.Struct({
  lang: Schema.Literals(["sv", "fi", "en"]),
  location: Location,
  /** The button the visitor opened, if any. */
  selected: Schema.NullOr(ButtonId),
});
export type AppModel = typeof AppModel.Type;

// INIT

export const init = (): AppModel => ({ lang: "sv", location: Location.Idle(), selected: null });
