import { AsyncResult } from "effect/reactivity";
import { Html } from "effect/ui/html";
import { GetNext } from "./api/queries/GetNext.ts";
import { AppMessage } from "./message.ts";
import { AppModel } from "./model.ts";

// The component's definition: its name, Schemas and queries, without `init`, `update` or `view`.
// `update.ts` and `view/` are typed against it and App.ts joins them with `make`.

export const AppDef = Html.component({
  name: "Coords",
  model: AppModel,
  message: AppMessage,
  queries: {
    next: {
      query: GetNext,
      // `args` is a pure function of the Model: a new skipped list or round is a new fetch.
      args: ({ model }) => ({ skipped: model.skipped, round: model.round }),
      // Show "Loading…" for the next place, not the old one while the new one loads.
      dropPrevious: true,
      // `onChange` turns a new result into a message, for when `update` must react to it. Here a
      // proposed point goes in the field, so confirming it is one press of Enter.
      onChange: (result) =>
        AsyncResult.isSuccess(result) && !result.waiting
          ? AppMessage.LoadedNext({ response: result.value })
          : undefined,
    },
  },
});
