import { Context, Effect, Layer, Stream } from "effect";
import type { Spot } from "./api/services/Api.ts";
import type { LocateError } from "./model.ts";

// WHERE THE POSITION COMES FROM
// The app asks this one service for the position and never calls `navigator.geolocation` itself.
// The browser entry (main.ts) provides `Geolocation.browser`; in `vite dev` the dev map
// (src/dev/) provides its own, so a developer can walk around Nykarleby from a desk. Swapping the
// Layer swaps the source: the rest of the app has no dev branches.

export class Geolocation extends Context.Service<
  Geolocation,
  {
    /** One position, when the visitor taps "Tillåt plats". */
    readonly current: Effect.Effect<Spot, typeof LocateError.Type>;
    /** Later positions as the visitor moves. The app follows them in a Subscription (App.ts). */
    readonly moves: Stream.Stream<Spot>;
  }
>()("Geolocation") {
  /** The phone's GPS: one reading per tap, no watching yet (prod behaviour unchanged). */
  static readonly browser = Layer.succeed(this, {
    // `Effect.callback` wraps a callback API (here `getCurrentPosition`) as an Effect, like `new Promise`.
    current: Effect.callback<Spot, typeof LocateError.Type>((resume) => {
      // Test build only (`vite build --mode bombadil`, see tests/bombadil): Bombadil can allow
      // location but not set a position, so the position comes from `?lat=…&lng=…`. Vite replaces
      // `import.meta.env.MODE` with a fixed string, so the normal build drops this block entirely.
      if (import.meta.env.MODE === "bombadil") {
        const query = new URLSearchParams(location.search);
        const lat = Number(query.get("lat"));
        const lng = Number(query.get("lng"));
        if (query.has("lat") && query.has("lng") && Number.isFinite(lat) && Number.isFinite(lng)) {
          resume(Effect.succeed({ lat, lng }));
          return;
        }
      }
      if (!navigator.geolocation) {
        resume(Effect.fail("unavailable"));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (p) => resume(Effect.succeed({ lat: p.coords.latitude, lng: p.coords.longitude })),
        // PERMISSION_DENIED is code 1; timeouts and "no position" are "unavailable".
        (e) => resume(Effect.fail(e.code === e.PERMISSION_DENIED ? "denied" : "unavailable")),
        { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
      );
    }),
    // `Stream.never` emits nothing and never ends: the real app does not follow the visitor yet.
    moves: Stream.never,
  });
}
