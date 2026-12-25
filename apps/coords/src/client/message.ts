import { CoordsNextResponse, CoordsRejection, GeoPoint } from "@tuttemuj/schema";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";

// MESSAGE
// Everything that can happen, as facts in the past tense. `LoadedNext` comes from the query's
// `onChange` (definition.ts), the Succeeded/Failed ones from the Commands (command.ts).

export const AppMessage = UiSchema.TaggedEnum({
  LoadedNext: { response: CoordsNextResponse },
  ChangedInput: { text: Schema.String },
  SubmittedCoords: {},
  SucceededSave: { name: Schema.String, location: GeoPoint },
  RejectedSave: { reason: CoordsRejection },
  FailedSave: {},
  ClickedSkip: {},
  ClickedNotInNykarleby: {},
  SucceededIgnore: { name: Schema.String },
  ClickedRetry: {},
});
export type AppMessage = typeof AppMessage.Type;
