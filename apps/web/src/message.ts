import { ButtonId, ButtonResultsResponse, IsoDate, Progress, SourceUrl } from "@tuttemuj/schema";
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
  /** A later position from `Geolocation.moves` (the dev map in `vite dev`), while walking. */
  MovedPosition: { position: Spot, today: IsoDate },
  ClickedButton: { id: ButtonId },
  ClickedBack: {},
  ClickedCollection: {},
  ClickedCloseCollection: {},
  SelectedCollectionTab: { tab: CollectionTab },
  // Settings.
  ClickedSettings: {},
  ClickedCloseSettings: {},
  ToggledShowGame: { checked: Schema.Boolean },
  RequestedOpenClear: {},
  RequestedCloseClear: {},
  ClickedConfirmClear: {},
  ClickedExport: {},
  // A `File` is not plain data, so it never goes in the Model: the message carries it to a Command.
  // `Schema.instanceOf(File)`, not `Schema.File`, so a logged message does not hold the bytes.
  ChoseImportFile: { files: Schema.Array(Schema.instanceOf(File)) },
  ReadImport: { progress: Progress },
  FailedImport: {},
  // From the queries' `onChange` (definition.ts): new answers that the progress records.
  LoadedGame: {},
  LoadedVisited: { placeIds: Schema.Array(Schema.String) },
  LoadedResults: { response: ButtonResultsResponse },
  /** The visitor followed a link to nykarlebyvyer.nu. */
  ClickedSource: { url: SourceUrl },
});
export type AppMessage = typeof AppMessage.Type;
