import { CoordsRejection, GeoPoint } from "@tuttemuj/schema";
import { Schema } from "effect";

// MODEL
// Only what the user did lives here. The place on screen comes from the `next` query (see
// definition.ts) and stays in the runtime's cache, never in the Model.

export const SaveError = Schema.Literals([...CoordsRejection.literals, "api"]);
export type SaveError = typeof SaveError.Type;

export const SavedPlace = Schema.Struct({ name: Schema.String, location: GeoPoint });

export const AppModel = Schema.Struct({
  /** The coordinate field. */
  input: Schema.String,
  saving: Schema.Boolean,
  saveError: Schema.NullOr(SaveError),
  /** These lists are forgotten on reload. Saved and ignored places are already on disk. */
  skipped: Schema.Array(Schema.String),
  saved: Schema.Array(SavedPlace),
  /** Marked "Not in Nykarleby". */
  ignored: Schema.Array(Schema.String),
  /** Bumped to fetch the next place again (see api/queries/GetNext.ts). */
  round: Schema.Number,
});
export type AppModel = typeof AppModel.Type;

// INIT
// Unlike apps/web, which waits for a click, the place starts loading at once: the query has args
// from the first render.

export const init = (): AppModel => ({
  input: "",
  saving: false,
  saveError: null,
  skipped: [],
  saved: [],
  ignored: [],
  round: 0,
});
