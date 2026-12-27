import "./dev.css";
import { Layer } from "effect";
import { Component } from "effect/ui";
import { BrowserHost, HtmlSubscription } from "effect/ui/html";
import { SetPosition } from "./command.ts";
import { DevDef, DevMessage, init } from "./model.ts";
import { DevPosition, devGeolocation, loadPosition } from "./position.ts";
import { update } from "./update.ts";
import { view } from "./view.ts";

// The dev map: `vite dev` only. main.ts loads this module with a dynamic `import()` behind
// `import.meta.env.DEV`, so `vite build` leaves all of it (and Leaflet) out.

/** Walking keys → metres north and east. */
const STEPS: Record<string, readonly [number, number]> = {
  ArrowUp: [1, 0],
  w: [1, 0],
  ArrowDown: [-1, 0],
  s: [-1, 0],
  ArrowLeft: [0, -1],
  a: [0, -1],
  ArrowRight: [0, 1],
  d: [0, 1],
};

const DevMap = DevDef.make({
  init,
  update,
  view,
  // While the panel is open, the arrow keys and WASD walk anywhere on the page. One `keydown`
  // listener on the document; `preventDefault` stops the page from scrolling, but only for the
  // keys the handler turns into a message. Keys typed into a field are left alone.
  subscriptions: ({ model }) => [
    model.open &&
      HtmlSubscription.onDocument(
        "keydown",
        ({ key, shift, editable, ctrl, meta, alt }) => {
          const step = STEPS[key.length === 1 ? key.toLowerCase() : key];
          if (!step || editable || ctrl || meta || alt) return undefined;
          const metres = shift ? 25 : 5;
          return DevMessage.PressedWalk({ north: step[0] * metres, east: step[1] * metres });
        },
        { preventDefault: true },
      ),
  ],
  // `SetPosition` needs `DevPosition`, which `withDevMap` provides below, shared with the app.
}).pipe(Component.provide(SetPosition.layer));

/**
 * The app's Layer with the dev map beside it. Both share one `DevPosition`: the map sets it, and
 * the app reads it as its `Geolocation`. A Layer is built once per `provide`, so the two get the
 * same instance (like one React context provider above two trees).
 */
export const withDevMap = <E, R>(app: Layer.Layer<never, E, R>) =>
  Layer.mergeAll(
    app.pipe(Layer.provide(devGeolocation)),
    Layer.suspend(() => {
      const root = document.createElement("div");
      root.id = "dev-root";
      document.body.append(root);
      return BrowserHost.mount(DevMap, { initialPosition: loadPosition() }, root);
    }),
  ).pipe(Layer.provide(DevPosition.layer));
