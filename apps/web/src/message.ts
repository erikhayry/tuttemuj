import { ButtonId, ButtonResultsResponse, IsoDate, SourceUrl } from "@tuttemuj/schema";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Spot } from "./api/services/Api.ts";
import { CollectionTab, LocateError } from "./model.ts";

// MESSAGE
// Everything that can happen, as facts in the past tense. The view and the Commands send these;
// `update` is the only place that reacts to them. Loading the buttons and results needs no
// messages: the queries load whenever the Model gives them args.

export const AppMessage = UiSchema.TaggedEnum({
  ClickedLocate: {},
  SucceededLocate: { position: Spot, today: IsoDate },
  FailedLocate: { reason: LocateError },
  ClickedButton: { id: ButtonId },
  ClickedBack: {},
  ClickedCollection: {},
  ClickedCloseCollection: {},
  SelectedCollectionTab: { tab: CollectionTab },
  // From the queries' `onChange` (definition.ts): new answers that the progress records.
  LoadedGame: {},
  LoadedVisited: { placeIds: Schema.Array(Schema.String) },
  LoadedResults: { response: ButtonResultsResponse },
  /** The visitor followed a link to nykarlebyvyer.nu. */
  ClickedSource: { url: SourceUrl },
});
export type AppMessage = typeof AppMessage.Type;
