import { AsyncResult } from "effect/reactivity";
import { AppDef } from "../definition.ts";
import { AppMessage } from "../message.ts";
import type { AppModel } from "../model.ts";
import { placeView } from "./place.ts";
import { savedView } from "./saved.ts";
import { appButton } from "./shared.ts";

// A fragment is a piece of one component's view, typed against its definition, so it can read
// `h.queries`. A query result is an `AsyncResult` (Initial, Success, Failure): like React Query's
// `{ data, isLoading, error }`, but one value in one state at a time.
const body = AppDef.fragment((h, model: AppModel) =>
  AsyncResult.match(h.queries.next, {
    onInitial: () => h.p.class("muted").children("Loading…"),
    onFailure: () =>
      h.div
        .class("card")
        .children(
          h.p("The local server did not answer."),
          appButton(h, "Try again", AppMessage.ClickedRetry()),
        ),
    onSuccess: ({ value: { place } }) =>
      place
        ? placeView(h, model, place)
        : h.p.class("card").children("No more places. Reload to see the skipped ones again."),
  }),
);

// The root view: `(h, model) -> HTML`. It never changes state; its handlers only send messages.
export const view = AppDef.view((h, model) => {
  const next = h.queries.next;
  return h.main
    .class("app")
    .children(
      h.header
        .class("app-header")
        .children(
          h.h1.class("app-title").children("Coords"),
          h.p
            .class("muted")
            .children(
              AsyncResult.isSuccess(next)
                ? `${next.value.remaining} places without coordinates`
                : "",
            ),
        ),
      body(h, model),
      savedView(h, model),
    );
});
