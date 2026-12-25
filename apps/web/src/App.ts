import { message as t } from "@tuttemuj/messages";
import { Layer } from "effect";
import { Component, Head } from "effect/ui";
import { HtmlHead } from "effect/ui/html";
import { Toaster } from "effect/ui/kit";
import { GetButtonResults } from "./api/queries/GetButtonResults.ts";
import { GetButtons } from "./api/queries/GetButtons.ts";
import { GetGame } from "./api/queries/GetGame.ts";
import { GetVisited } from "./api/queries/GetVisited.ts";
import { Api } from "./api/services/Api.ts";
import { ShowBadgeToast } from "./command.ts";
import { AppDef } from "./definition.ts";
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
  // The document's head as a pure function of the Model, instead of Foldkit's `{ title, body }`.
  head: ({ model }) => [Head.title(t(model.lang, "app.title")), HtmlHead.lang(model.lang)],
}).pipe(
  // `Component.provide` is `Effect.provide` for a component: it gives the component the Layers
  // its queries and Commands need. Only the platform `HttpClient` is left for the entry module.
  // `provideMerge` keeps `Toaster` visible to the view's `ToasterRelay` too, so the Command and the
  // relay share one Toaster.
  Component.provide(
    Layer.mergeAll(
      Layer.mergeAll(GetButtons.layer, GetButtonResults.layer, GetVisited.layer).pipe(
        Layer.provide(Api.layer),
      ),
      GetGame.layer,
      ShowBadgeToast.layer.pipe(Layer.provideMerge(Toaster.layer)),
    ),
  ),
);
