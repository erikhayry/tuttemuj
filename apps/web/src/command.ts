import { message as t } from "@tuttemuj/messages";
import { BadgeId, Lang, PROGRESS_STORAGE_KEY, Progress } from "@tuttemuj/schema";
import { Effect, Schema } from "effect";
import { Command, Component } from "effect/ui";
import { Toaster } from "effect/ui/kit";
import { isoDate } from "./game/dates.ts";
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
        resume(
          Effect.succeed(
            AppMessage.SucceededLocate({ position: { lat, lng }, today: isoDate(new Date()) }),
          ),
        );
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
              // The day comes with the position: `update` is pure and never reads the clock.
              today: isoDate(new Date()),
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

/** Keep the progress in local storage. It stays on this device; nothing is sent anywhere. */
export const SaveProgress = Command.make(
  "SaveProgress",
  { args: { progress: Progress } },
  ({ progress }) =>
    Effect.sync(() => {
      // Encoding with the Schema writes exactly the shape `loadProgress` (main.ts) decodes.
      localStorage.setItem(
        PROGRESS_STORAGE_KEY,
        JSON.stringify(Schema.encodeSync(Progress)(progress)),
      );
      // `Component.noop`: the Command reports nothing back, there is no message to send.
    }).pipe(Effect.as(Component.noop)),
);

/** How long a toast stays, in milliseconds (docs/gamification.md: 3 s). */
const TOAST_MS = 3000;

// A `Command.Service` needs a service, here the kit's `Toaster`, which passes the toast to the
// `ToastProvider` drawn in the view (view/view.ts). With no `success` it reports nothing back.
export class ShowGameToast extends Command.Service<ShowGameToast>()("game/ShowGameToast", {
  args: { badges: Schema.Array(BadgeId), gems: Schema.Array(Schema.String), lang: Lang },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const toaster = yield* Toaster;
      return ({ badges, gems, lang }) =>
        Effect.gen(function* () {
          if (gems.length > 0) {
            yield* toaster.add({
              id: `gem-${gems.join("-")}`,
              title: t(lang, "game.toast.gem"),
              timeout: TOAST_MS,
            });
          }
          if (badges.length > 0) {
            yield* toaster.add({
              id: `badge-${badges.join("-")}`,
              title: t(lang, "game.toast.badge", {
                names: badges.map((id) => t(lang, `badges.${id}.title`)).join(", "),
              }),
              timeout: TOAST_MS,
            });
          }
        });
    }),
  );
}
