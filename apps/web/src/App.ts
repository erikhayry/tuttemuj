import { message as t } from "@tuttemuj/messages";
import { Effect, Layer, Stream } from "effect";
import { Component, Head, Subscription } from "effect/ui";
import { HtmlHead } from "effect/ui/html";
import { Toaster } from "effect/ui/kit";
import { GetButtonResults } from "./api/queries/GetButtonResults.ts";
import { GetButtons } from "./api/queries/GetButtons.ts";
import { GetGame } from "./api/queries/GetGame.ts";
import { GetVisited } from "./api/queries/GetVisited.ts";
import { Api } from "./api/services/Api.ts";
import { Locate, ShowGameToast } from "./command.ts";
import { AppDef } from "./definition.ts";
import { isoDate } from "./game/dates.ts";
import { Geolocation } from "./geolocation.ts";
import { AppMessage } from "./message.ts";
import { init } from "./model.ts";
import { update } from "./update.ts";
import { view } from "./view/view.ts";

// The root component. Its pieces live one file each:
//   definition.ts  name, Schemas and queries
//   model.ts       state and `init`
//   message.ts     everything that can happen
//   update.ts      (state, message) -> new state and Commands
//   command.ts     side effects: the position, saving progress, toasts
//   game/          badge rules and progress, as pure functions
//   api/           the API client and the queries that read it
//   view/          state -> HTML
// This file only joins them with `make`. A Foldkit app is the same four things (Model, init,
// update, view); Effect UI adds queries and Layers.
export const App = AppDef.make({
  init,
  update,
  view,
  // A Subscription is a Stream that runs while it is listed ("while located, follow the moves").
  // Each element it emits is sent to `update` as a message. Its source is the `Geolocation`
  // service, so the dev map (or a test) can drive it. Like a `useEffect` that subscribes and
  // cleans up, but the runtime starts and stops it by comparing keys after each update.
  subscriptions: ({ model }) => [
    model.location._tag === "Located" &&
      Subscription.make(
        "position",
        // `Stream.unwrap` builds a Stream from an Effect that returns one: get the service, then
        // its moves.
        Stream.unwrap(
          Effect.gen(function* () {
            const geolocation = yield* Geolocation;
            return geolocation.moves.pipe(
              Stream.map((position) =>
                AppMessage.MovedPosition({ position, today: isoDate(new Date()) }),
              ),
            );
          }),
        ),
      ),
  ],
  // The document's head as a pure function of the Model, instead of Foldkit's `{ title, body }`.
  head: ({ model }) => [Head.title(t(model.lang, "app.title")), HtmlHead.lang(model.lang)],
}).pipe(
  // `Component.provide` is `Effect.provide` for a component: it gives the component the Layers
  // its queries and Commands need. Only the platform `HttpClient` and the `Geolocation` source are left for the entry module.
  // `provideMerge` keeps `Toaster` visible to the view's `ToasterRelay` too, so the Command and the
  // relay share one Toaster.
  Component.provide(
    Layer.mergeAll(
      Layer.mergeAll(GetButtons.layer, GetButtonResults.layer, GetVisited.layer).pipe(
        Layer.provide(Api.layer),
      ),
      GetGame.layer,
      ShowGameToast.layer.pipe(Layer.provideMerge(Toaster.layer)),
      Locate.layer,
    ),
  ),
);
