import { message as t } from "@tuttemuj/messages";
import { BadgeId, Lang, PROGRESS_STORAGE_KEY, Progress } from "@tuttemuj/schema";
import { Effect, Schema } from "effect";
import { Command, Component } from "effect/ui";
import { Toaster } from "effect/ui/kit";
import { isoDate } from "./game/dates.ts";
import { Geolocation } from "./geolocation.ts";
import { AppMessage } from "./message.ts";

// COMMANDS
// A Command is a side effect described as data: `update` returns it, the runtime runs it and sends
// back the message it ends with. `Command.make` is for bodies that need no services of their own.

/**
 * Ask for the position once. In the browser that shows its own permission prompt. The body only
 * asks the `Geolocation` service (geolocation.ts), so the dev map can stand in for the GPS.
 */
export class Locate extends Command.Service<Locate>()("Locate", { success: AppMessage }) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const geolocation = yield* Geolocation;
      return () =>
        geolocation.current.pipe(
          // `Effect.match` turns both outcomes into a message, so the Command never fails.
          Effect.match({
            // The day comes with the position: `update` is pure and never reads the clock.
            onSuccess: (position) =>
              AppMessage.SucceededLocate({ position, today: isoDate(new Date()) }),
            onFailure: (reason) => AppMessage.FailedLocate({ reason }),
          }),
        );
    }),
  );
}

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
