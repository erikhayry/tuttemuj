import { emptyProgress } from "@tuttemuj/schema";
import { SaveProgress } from "./command.ts";
import { AppDef } from "./definition.ts";
import { ExportProgress, ReadProgressFile, SaveSettings } from "./settings-command.ts";

// UPDATE for the settings screen. Spread into `update` (update.ts), so each message still has
// exactly one handler; this file only keeps update.ts small.

export const settingsUpdate = {
  ClickedSettings: AppDef.update("ClickedSettings", ($) =>
    $.evolve({ screen: "settings", settingsNote: "none" }),
  ),
  ClickedCloseSettings: AppDef.update("ClickedCloseSettings", ($) => $.evolve({ screen: "main" })),

  ToggledShowGame: AppDef.update("ToggledShowGame", ($, { checked }) => {
    const settings = { ...$.model.settings, showGame: checked };
    return $.evolve({ settings }).run(SaveSettings.make({ settings }));
  }),

  // The kit's AlertDialog is controlled: it asks to open and close, and the Model decides.
  RequestedOpenClear: AppDef.update("RequestedOpenClear", ($) =>
    $.evolve({ confirmingClear: true }),
  ),
  RequestedCloseClear: AppDef.update("RequestedCloseClear", ($) =>
    $.evolve({ confirmingClear: false }),
  ),
  ClickedConfirmClear: AppDef.update("ClickedConfirmClear", ($) => {
    const progress = emptyProgress();
    return $.evolve({ progress, confirmingClear: false, settingsNote: "cleared" }).run(
      SaveProgress.make({ progress }),
    );
  }),

  ClickedExport: AppDef.update("ClickedExport", ($) =>
    $.run(ExportProgress.make({ progress: $.model.progress, today: $.model.today })),
  ),
  ChoseImportFile: AppDef.update("ChoseImportFile", ($, { files: [file] }) =>
    file === undefined ? $.model : $.run(ReadProgressFile.make({ file })),
  ),
  // An imported collection replaces this one (the file comes from the visitor's other phone).
  ReadImport: AppDef.update("ReadImport", ($, { progress }) =>
    $.evolve({ progress, settingsNote: "imported" }).run(SaveProgress.make({ progress })),
  ),
  FailedImport: AppDef.update("FailedImport", ($) => $.evolve({ settingsNote: "importFailed" })),
};
