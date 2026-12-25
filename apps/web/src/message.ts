import { ButtonId } from "@tuttemuj/schema";
import { UiSchema } from "effect/ui";
import { Spot } from "./api/services/Api.ts";
import { LocateError } from "./model.ts";

// MESSAGE
// Everything that can happen, as facts in the past tense. The view and the Commands send these;
// `update` is the only place that reacts to them. Loading the buttons and results needs no
// messages: the queries load whenever the Model gives them args.

export const AppMessage = UiSchema.TaggedEnum({
  ClickedLocate: {},
  SucceededLocate: { position: Spot },
  FailedLocate: { reason: LocateError },
  ClickedButton: { id: ButtonId },
  ClickedBack: {},
});
export type AppMessage = typeof AppMessage.Type;
