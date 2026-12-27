import { Effect } from "effect";
import { Command, Component } from "effect/ui";
import { Spot } from "../api/services/Api.ts";
import { DevMessage } from "./model.ts";
import { DevPosition } from "./position.ts";

/** Move the simulated GPS. The app hears it through its `Geolocation` (dev/position.ts). */
export class SetPosition extends Command.Service<SetPosition>()("dev/SetPosition", {
  args: { position: Spot },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const devPosition = yield* DevPosition;
      return ({ position }) => devPosition.set(position);
    }),
  );
}

/** Copy "lat, lng" to the clipboard, e.g. to paste into an issue or the coords tool. */
export const CopyPosition = Command.make(
  "dev/CopyPosition",
  { args: { position: Spot } },
  ({ position }) =>
    Effect.tryPromise(() =>
      navigator.clipboard.writeText(`${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}`),
    ).pipe(Effect.match({ onSuccess: () => DevMessage.Copied(), onFailure: () => Component.noop })),
);
