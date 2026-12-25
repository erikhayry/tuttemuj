import { message as t } from "@tuttemuj/messages";
import { AppDef } from "../definition.ts";
import { body } from "./screens.ts";

// The root view: `(h, model) -> HTML`. It never changes state; its handlers only send messages.
// The document title is set by the component's `head` (App.ts), not here.
export const view = AppDef.view((h, model) =>
  h.main
    .class("app")
    .children(
      h.header(
        h.h1.class("app-title").children(t(model.lang, "app.title")),
        h.p.class("app-tagline", "muted").children(t(model.lang, "app.tagline")),
      ),
      body(h, model),
    ),
);
