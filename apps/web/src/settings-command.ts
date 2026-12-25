import { Progress, SETTINGS_STORAGE_KEY, Settings } from "@tuttemuj/schema";
import { Effect, Schema } from "effect";
import { Command, Component } from "effect/ui";
import { HtmlFiles } from "effect/ui/html";
import { AppMessage } from "./message.ts";

// The Commands of the settings screen: save the settings, and export or import the progress as a
// file (for a new phone). Like the progress, nothing leaves the device except by the visitor's hand.

export const SaveSettings = Command.make(
  "SaveSettings",
  { args: { settings: Settings } },
  ({ settings }) =>
    Effect.sync(() =>
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(Schema.encodeSync(Settings)(settings)),
      ),
    ).pipe(Effect.as(Component.noop)),
);

/** The file is built here from plain args, not in `update`. The browser never says if it was saved. */
export const ExportProgress = Command.make(
  "ExportProgress",
  { args: { progress: Progress, today: Schema.String } },
  ({ progress, today }) =>
    HtmlFiles.download(
      new File(
        [JSON.stringify(Schema.encodeSync(Progress)(progress), null, 2)],
        `tuttemuj-samling-${today}.json`,
        { type: "application/json" },
      ),
    ).pipe(Effect.as(Component.noop)),
);

/**
 * Read a chosen file and decode it with the Progress Schema: a file from elsewhere, or a broken one,
 * becomes `FailedImport` instead of a bad Model. `mode: "switch"` stops a read still running when
 * another file is chosen.
 */
export const ReadProgressFile = Command.make(
  "ReadProgressFile",
  { args: { file: Schema.instanceOf(File) }, mode: "switch" },
  ({ file }) =>
    HtmlFiles.readAsText(file).pipe(
      Effect.flatMap((text) =>
        Effect.try(() => JSON.parse(text) as unknown).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Progress)),
        ),
      ),
      Effect.match({
        onSuccess: (progress) => AppMessage.ReadImport({ progress }),
        onFailure: () => AppMessage.FailedImport(),
      }),
    ),
);
