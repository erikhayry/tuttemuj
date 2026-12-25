import { Html } from "effect/ui/html";
import { GetButtonResults } from "./api/queries/GetButtonResults.ts";
import { GetButtons } from "./api/queries/GetButtons.ts";
import { AppMessage } from "./message.ts";
import { AppModel } from "./model.ts";

// The component's definition: its name, Schemas and queries, without `init`, `update` or `view`.
// `update.ts` and `view/` are typed against it and App.ts joins them with `make` (the guide's way
// to write a component in several files). `Html.component` gives the view the HTML elements.

export const AppDef = Html.component({
  name: "App",
  model: AppModel,
  message: AppMessage,
  queries: {
    // `args` is a pure function of the Model. `undefined` turns the query off: no position, no
    // request. A new position is new args, so the buttons load again by themselves.
    buttons: {
      query: GetButtons,
      args: ({ model }) =>
        model.location._tag === "Located" ? model.location.position : undefined,
    },
    // Only the open button's results are fetched. When the visitor goes back or opens another
    // button, the args change, so an answer that arrives late for the old button lands in the
    // cache under its own args and is never shown (the stale-answer fix of PR #238).
    // `dropPrevious` shows "loading" instead of the previous button's results while the new
    // ones load.
    results: {
      query: GetButtonResults,
      args: ({ model }) =>
        model.selected !== null && model.location._tag === "Located"
          ? { id: model.selected, ...model.location.position }
          : undefined,
      dropPrevious: true,
    },
  },
});
