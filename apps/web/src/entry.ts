import { Runtime } from "foldkit";
import { init, Message, Model, update, view } from "./main.ts";

// A Foldkit app is four things: a Model (state), `update` (state + Message -> new state), `view`
// (state -> HTML) and `init`. Like Redux/Elm: the view never changes state, it only sends Messages.
const application = Runtime.makeApplication({
  Model,
  init,
  update,
  view,
  container: document.getElementById("root"),
  devTools: { Message },
});

Runtime.run(application);

// The service worker makes the app installable and keeps the app shell available offline.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js");
}

// Test build only (tests/bombadil): the browser keeps just 250 request timings by default, and a
// long random run makes more. Bombadil reads them to check that the app calls no other site.
if (import.meta.env.MODE === "bombadil") performance.setResourceTimingBufferSize(100_000);
