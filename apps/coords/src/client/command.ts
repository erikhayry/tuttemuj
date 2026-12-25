import { CoordsSaveRequest } from "@tuttemuj/schema";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { Api } from "./api/services/Api.ts";
import { AppMessage } from "./message.ts";

// COMMANDS
// A Command is a side effect described as data: `update` returns it, the runtime runs it and sends
// back the message it ends with. These need the `Api` service, so they are `Command.Service`s:
// `toLayer` captures `Api` when the Layer is built, so the component requires only `Save` and
// `Ignore` (and a test can swap them for fakes).

/** Write the coordinates to data/sources/manual-places.json. */
export class Save extends Command.Service<Save>()("coords/Save", {
  args: CoordsSaveRequest.fields,
  success: AppMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return (body) =>
        api.save(body).pipe(
          // `Effect.match` turns both outcomes into a message, so the Command never fails.
          Effect.match({
            onSuccess: (response) =>
              response.result === "saved"
                ? AppMessage.SucceededSave({ name: response.name, location: response.location })
                : AppMessage.RejectedSave({ reason: response.reason }),
            onFailure: () => AppMessage.FailedSave(),
          }),
        );
    }),
  );
}

/** Add the place to data/sources/ignored-places.json ("Not in Nykarleby"). */
export class Ignore extends Command.Service<Ignore>()("coords/Ignore", {
  args: { name: Schema.String },
  success: AppMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ name }) =>
        api.ignore(name).pipe(
          Effect.match({
            onSuccess: ({ name }) => AppMessage.SucceededIgnore({ name }),
            onFailure: () => AppMessage.FailedSave(),
          }),
        );
    }),
  );
}
