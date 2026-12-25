import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { BrowserHost } from "effect/ui/html";
import { App } from "./App.ts";

// The browser entry: it defines no components and provides only platform Layers (here `fetch` as
// the HTTP client). A test can mount the same App with a fake client.
//
// `BrowserHost.mount` returns a Layer, and the app stays mounted while that Layer is alive.
// `Layer.suspend` reads `document` when the Layer is built, not when this module is imported.
export const Main = Layer.suspend(() =>
  BrowserHost.mount(App, {}, document.getElementById("root") as HTMLElement),
).pipe(Layer.provide(FetchHttpClient.layer));

// `Layer.launch` builds the Layer and keeps it running; `runFork` starts that in the background.
Layer.launch(Main).pipe(Effect.runFork);

// The service worker makes the app installable and keeps the app shell available offline.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js");
}
