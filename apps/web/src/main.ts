import {
  defaultSettings,
  emptyProgress,
  PROGRESS_STORAGE_KEY,
  Progress,
  SETTINGS_STORAGE_KEY,
  Settings,
} from "@tuttemuj/schema";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { BrowserHost } from "effect/ui/html";
import { App } from "./App.ts";
import { isoDate } from "./game/dates.ts";
import { Geolocation } from "./geolocation.ts";

/**
 * A saved value, decoded with its Schema. Anything missing or broken gives the fallback, so a bad
 * value in local storage can never stop the app from opening.
 */
const load = <A>(key: string, schema: Schema.Codec<A, unknown>, fallback: () => A): A => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? Schema.decodeUnknownSync(schema)(JSON.parse(saved)) : fallback();
  } catch {
    return fallback();
  }
};

// The browser entry: it defines no components and provides only platform Layers (here `fetch` as
// the HTTP client and where the position comes from). A test can mount the same App with fakes.
//
// `BrowserHost.mount` returns a Layer, and the app stays mounted while that Layer is alive.
// `Layer.suspend` reads `document` when the Layer is built, not when this module is imported.
const app = Layer.suspend(() =>
  BrowserHost.mount(
    App,
    {
      initialProgress: load(PROGRESS_STORAGE_KEY, Progress, emptyProgress),
      initialSettings: load(SETTINGS_STORAGE_KEY, Settings, defaultSettings),
      today: isoDate(new Date()),
    },
    document.getElementById("root") as HTMLElement,
  ),
).pipe(Layer.provide(FetchHttpClient.layer));

// `vite dev` only: the dev map (src/dev/) stands in for the GPS. Vite replaces
// `import.meta.env.DEV` with `false` in `vite build`, so this branch and the dynamic `import()`
// are dropped and no map code ships. `Layer.unwrap` turns "an Effect that gives a Layer" (here:
// load the module, then build its Layer) into a Layer.
export const Main = import.meta.env.DEV
  ? Layer.unwrap(
      Effect.promise(() => import("./dev/main.ts")).pipe(Effect.map((m) => m.withDevMap(app))),
    )
  : app.pipe(Layer.provide(Geolocation.browser));

// `Layer.launch` builds the Layer and keeps it running; `runFork` starts that in the background.
Layer.launch(Main).pipe(Effect.runFork);

// The service worker makes the app installable and keeps the app shell available offline.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js");
}

// Test build only (tests/bombadil): the browser keeps just 250 request timings by default, and a
// long random run makes more. Bombadil reads them to check that the app calls no other site.
if (import.meta.env.MODE === "bombadil") performance.setResourceTimingBufferSize(100_000);
