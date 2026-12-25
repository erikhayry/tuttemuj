import { Effect } from "effect";
import { Command } from "effect/ui";
import { AppMessage } from "./message.ts";

// COMMANDS
// A Command is a side effect described as data: `update` returns it, the runtime runs it and sends
// back the message it ends with. `Command.make` is for bodies that need no services of their own.

/** Ask the browser for the position. The browser shows its own permission prompt. */
export const Locate = Command.make("Locate", {}, () =>
  // `Effect.callback` wraps a callback API (here `getCurrentPosition`) as an Effect, like `new Promise`.
  Effect.callback<AppMessage>((resume) => {
    // Test build only (`vite build --mode bombadil`, see tests/bombadil): Bombadil can allow
    // location but not set a position, so the position comes from `?lat=…&lng=…`. Vite replaces
    // `import.meta.env.MODE` with a fixed string, so the normal build drops this block entirely.
    if (import.meta.env.MODE === "bombadil") {
      const query = new URLSearchParams(location.search);
      const lat = Number(query.get("lat"));
      const lng = Number(query.get("lng"));
      if (query.has("lat") && query.has("lng") && Number.isFinite(lat) && Number.isFinite(lng)) {
        resume(Effect.succeed(AppMessage.SucceededLocate({ position: { lat, lng } })));
        return;
      }
    }
    if (!navigator.geolocation) {
      resume(Effect.succeed(AppMessage.FailedLocate({ reason: "unavailable" })));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resume(
          Effect.succeed(
            AppMessage.SucceededLocate({
              position: { lat: p.coords.latitude, lng: p.coords.longitude },
            }),
          ),
        ),
      (e) =>
        resume(
          Effect.succeed(
            AppMessage.FailedLocate({
              // PERMISSION_DENIED is code 1; timeouts and "no position" are "unavailable".
              reason: e.code === e.PERMISSION_DENIED ? "denied" : "unavailable",
            }),
          ),
        ),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  }),
);
