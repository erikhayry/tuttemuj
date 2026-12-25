import { emptyProgress, PROGRESS_STORAGE_KEY, Progress } from "@tuttemuj/schema";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { BrowserHost } from "effect/ui/html";
import { App } from "./App.ts";
import { isoDate } from "./game/dates.ts";

/**
 * The saved progress, decoded with its Schema. Anything missing or broken starts empty, so a bad
 * value in local storage can never stop the app from opening.
 */
const loadProgress = (): Progress => {
  try {
    const saved = localStorage.getItem(PROGRESS_STORAGE_KEY);
    return saved ? Schema.decodeUnknownSync(Progress)(JSON.parse(saved)) : emptyProgress();
  } catch {
    return emptyProgress();
  }
};

// The browser entry: it defines no components and provides only platform Layers (here `fetch` as
// the HTTP client). A test can mount the same App with a fake client.
//
// `BrowserHost.mount` returns a Layer, and the app stays mounted while that Layer is alive.
// `Layer.suspend` reads `document` when the Layer is built, not when this module is imported.
export const Main = Layer.suspend(() =>
  BrowserHost.mount(
    App,
    { initialProgress: loadProgress(), today: isoDate(new Date()) },
    document.getElementById("root") as HTMLElement,
  ),
).pipe(Layer.provide(FetchHttpClient.layer));

// `Layer.launch` builds the Layer and keeps it running; `runFork` starts that in the background.
Layer.launch(Main).pipe(Effect.runFork);

// The service worker makes the app installable and keeps the app shell available offline.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js");
}

// Test build only (tests/bombadil): the browser keeps just 250 request timings by default, and a
// long random run makes more. Bombadil reads them to check that the app calls no other site.
if (import.meta.env.MODE === "bombadil") performance.setResourceTimingBufferSize(100_000);
