import { AsyncResult } from "effect/reactivity";
import { Html } from "effect/ui/html";
import { GetButtonResults } from "./api/queries/GetButtonResults.ts";
import { GetButtons } from "./api/queries/GetButtons.ts";
import { GetGame } from "./api/queries/GetGame.ts";
import { GetVisited } from "./api/queries/GetVisited.ts";
import { AppMessage } from "./message.ts";
import { AppModel, AppProps } from "./model.ts";

// The component's definition: its name, Schemas and queries, without `init`, `update` or `view`.
// `update.ts` and `view/` are typed against it and App.ts joins them with `make` (the guide's way
// to write a component in several files). `Html.component` gives the view the HTML elements.

const position = ({ model }: { model: AppModel }) =>
  model.location._tag === "Located" ? model.location.position : undefined;

/** A fresh Success as a message; anything else (loading, failed, an old value) sends nothing. */
const onSuccess =
  <A>(toMessage: (value: A) => AppMessage) =>
  (result: AsyncResult.AsyncResult<A, unknown>) =>
    AsyncResult.isSuccess(result) && !result.waiting ? toMessage(result.value) : undefined;

export const AppDef = Html.component({
  name: "App",
  props: AppProps,
  model: AppModel,
  message: AppMessage,
  queries: {
    // `args` is a pure function of the Model. `undefined` turns the query off: no position, no
    // request. A new position is new args, so the buttons load again by themselves.
    buttons: { query: GetButtons, args: position },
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
      // `onChange` turns a new result into a message, so `update` can react to it: here the
      // progress records the answers that were shown. Fetched data still stays in the query.
      onChange: onSuccess((response) => AppMessage.LoadedResults({ response })),
    },
    // The places within 50 m: a visit, for the walking badges.
    visited: {
      query: GetVisited,
      args: position,
      onChange: onSuccess(({ places }) =>
        AppMessage.LoadedVisited({ placeIds: places.map((p) => p.placeId) }),
      ),
    },
    // The badge catalogue, fetched once at start. `{}` args: always on.
    game: {
      query: GetGame,
      args: () => ({}),
      onChange: onSuccess(() => AppMessage.LoadedGame()),
    },
  },
});
