import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { BrowserHost } from "effect/ui/html";
import { App } from "./App.ts";

// The browser entry: it mounts App and provides only platform Layers (`fetch` as the HTTP client).
// `BrowserHost.mount` returns a Layer, and the app stays mounted while that Layer is alive;
// `Layer.launch` builds it and keeps it running, `runFork` starts that in the background.
Layer.suspend(() =>
  BrowserHost.mount(App, {}, document.getElementById("root") as HTMLElement),
).pipe(Layer.provide(FetchHttpClient.layer), Layer.launch, Effect.runFork);
