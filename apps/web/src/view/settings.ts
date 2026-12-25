import { type MessageKey, message as t } from "@tuttemuj/messages";
import { AlertDialog, Switch } from "effect/ui/kit";
import { AppDef } from "../definition.ts";
import { AppMessage } from "../message.ts";
import type { AppModel, SettingsNote } from "../model.ts";
import { appButton } from "./shared.ts";

// The settings screen: the game on or off, export/import of the collection, and clearing it.
// `Switch` and `AlertDialog` come from the kit: headless and controlled, so their state is ours
// (`settings.showGame`, `confirmingClear`) and they only report what the visitor asked for.

const NOTES: Record<Exclude<SettingsNote, "none">, MessageKey> = {
  imported: "settings.note.imported",
  importFailed: "settings.note.import-failed",
  cleared: "settings.note.cleared",
};

export const settingsView = AppDef.fragment((h, model: AppModel) => {
  const { lang } = model;
  return h.section.class("stack").children(
    appButton(h, `← ${t(lang, "nav.back")}`, AppMessage.ClickedCloseSettings()).class(
      "link-button",
    ),
    h.h2.class("section-title").children(t(lang, "settings.title")),
    model.settingsNote !== "none" &&
      h.p
        .class("card", "notice")
        .attrs({ role: "status" })
        .children(t(lang, NOTES[model.settingsNote])),

    Switch(h, {
      props: { checked: model.settings.showGame, name: "show-game" },
      onToggle: ({ checked }) => AppMessage.ToggledShowGame({ checked }),
      view: (parts) =>
        h.label
          .class("card", "setting")
          .children(
            t(lang, "settings.show-game"),
            parts
              .root(h.button.class("switch"))
              .children(parts.thumb(h.span.class("switch-thumb"))),
          ),
    }),

    h.div.class("card", "stack").children(
      h.p.class("muted").children(t(lang, "settings.transfer.help")),
      appButton(h, t(lang, "settings.export"), AppMessage.ClickedExport()).class("secondary"),
      // A label around a hidden file input is the "choose a file" button: the browser opens its
      // picker. `.value("")` empties the input, so choosing the same file again still reports it.
      h.label.class("button", "secondary", "file-button").children(
        t(lang, "settings.import"),
        h.input
          .attrs({ type: "file", accept: ".json,application/json" })
          .class("visually-hidden")
          .value("")
          .on("change", ({ files }) => AppMessage.ChoseImportFile({ files })),
      ),
    ),

    AlertDialog(h, {
      props: { open: model.confirmingClear },
      onEmit: {
        RequestedOpen: () => AppMessage.RequestedOpenClear(),
        RequestedClose: () => AppMessage.RequestedCloseClear(),
        Settled: () => undefined,
      },
      view: (dialog) =>
        h.div(
          dialog.trigger(h.button.class("button", "danger")).children(t(lang, "settings.clear")),
          dialog.portal(h.div)?.children(
            // The backdrop is an optional part: a page-wide layer behind the popup. A press on
            // it asks nothing of an AlertDialog, so it only dims the page.
            dialog.backdrop(h.div.class("dialog-backdrop")),
            dialog
              .popup(h.div.class("dialog"))
              .children(
                dialog.title(h.h2.class("section-title")).children(t(lang, "settings.clear.title")),
                dialog.description(h.p).children(t(lang, "settings.clear.body")),
                h.div
                  .class("dialog-actions")
                  .children(
                    dialog
                      .initialFocus(dialog.close(h.button.class("button", "secondary")))
                      .children(t(lang, "settings.cancel")),
                    h.button
                      .class("button", "danger")
                      .on("click", AppMessage.ClickedConfirmClear())
                      .children(t(lang, "settings.clear.confirm")),
                  ),
              ),
          ),
        ),
    }),
  );
});
