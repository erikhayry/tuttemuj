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
