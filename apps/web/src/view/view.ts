import { message as t } from "@tuttemuj/messages";
import { ToasterRelay, ToastProvider } from "effect/ui/kit";
import { AppDef } from "../definition.ts";
import { AppMessage } from "../message.ts";
import type { AppModel } from "../model.ts";
import { badgeStar } from "./header.ts";
import { body } from "./screens.ts";
import { appButton } from "./shared.ts";

// The root view: `(h, model) -> HTML`. It never changes state; its handlers only send messages.
// The document title is set by the component's `head` (App.ts), not here.

const page = AppDef.fragment((h, model: AppModel) =>
  h.main
    .class("app")
    .children(
      h.header
        .class("app-header")
        .children(
          h.div(
            h.h1.class("app-title").children(t(model.lang, "app.title")),
            h.p.class("app-tagline", "muted").children(t(model.lang, "app.tagline")),
          ),
          model.settings.showGame && badgeStar(h, model),
        ),
      body(h, model),
      model.screen === "main" &&
        h.footer
          .class("app-footer")
          .children(
            appButton(h, t(model.lang, "settings.title"), AppMessage.ClickedSettings()).class(
              "link-button",
            ),
          ),
    ),
);

// Toasts ("Nytt märke: …") come from the kit. `ToastProvider` is headless: it keeps the toasts,
// their timers and ARIA in its own Model; we draw the markup and style it (styles.css).
// `ToasterRelay` passes on what the `ShowBadgeToast` Command posts through the `Toaster` service
// (command.ts), so `update` only issues a Command, like for any other side effect.
export const view = AppDef.view((h, model) =>
  ToastProvider(h, {
    props: { limit: 3 },
    view: (toasts) =>
      h.div(
        page(h, model),
        ToasterRelay(h, {}),
        toasts
          .viewport(h.div.class("toasts"))
          .children(
            toasts.toasts.map((toast) =>
              toasts
                .root({ element: h.div.class("toast"), toast })
                .children(toasts.title({ element: h.p, toast }).children(toast.title)),
            ),
          ),
      ),
  }),
);
