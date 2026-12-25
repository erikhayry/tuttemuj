import { Layer } from "effect";
import { Component, Head } from "effect/ui";
import { GetNext } from "./api/queries/GetNext.ts";
import { Api } from "./api/services/Api.ts";
import { Ignore, Save } from "./command.ts";
import { AppDef } from "./definition.ts";
import { init } from "./model.ts";
import { update } from "./update.ts";
import { view } from "./view/view.ts";

// The root component, split the same way as apps/web:
//   definition.ts  name, Schemas and the `next` query
//   model.ts       state and `init`
//   message.ts     everything that can happen
//   update.ts      (state, message) -> new state and Commands
//   command.ts     Save and Ignore
//   api/           the client for the local server and the query that reads it
//   view/          state -> HTML
export const App = AppDef.make({
  init,
  update,
  view,
  head: () => [Head.title("Tuttemuj coords")],
}).pipe(
  // `Component.provide` is `Effect.provide` for a component: the query and Commands get `Api`
  // here, so only the platform `HttpClient` is left for main.ts.
  Component.provide(
    Layer.mergeAll(GetNext.layer, Save.layer, Ignore.layer).pipe(Layer.provide(Api.layer)),
  ),
);
