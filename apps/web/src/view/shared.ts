import { type MessageKey, message as t } from "@tuttemuj/messages";
import type { ButtonId, Lang } from "@tuttemuj/schema";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button } from "effect/ui/kit";
import { AppMessage } from "../message.ts";

// VIEW
// All visible text goes through `t(lang, key)`, so nothing in the view is hard-coded Swedish.
//
// These are view functions: plain functions of `h` with no state of their own, like a React
// component without hooks. `Html.H<AppMessage>` is the element builder a view gets, typed by the
// messages its handlers may send. An element is `h.tag`, then attributes and handlers chained on
// it, then `.children(...)`; `false`, `null` and `undefined` children render nothing.

export type H = Html.H<AppMessage>;

export const buttonKey = (id: ButtonId): MessageKey => `buttons.${id}.label`;

// `C extends View.Children<AppMessage>` keeps the children's own type, as the guide recommends
// for a view function that takes children; `= []` makes them optional.
export const notice = <C extends View.Children<AppMessage> = []>(
  h: H,
  lang: Lang,
  key: MessageKey,
  extra?: C,
) => h.div.class("card", "notice").children(h.p(t(lang, key)), extra ?? []);

export const loading = (h: H, lang: Lang) => h.p.class("muted").children(t(lang, "status.loading"));

// `Button` from the kit is a headless button: it renders our `<button>`, sets `type="button"` and
// the disabled state, and sends `onPress` on click, Space or Enter. It brings no styles; the
// `button` class is ours, styled in styles.css.
export const appButton = (h: H, label: string, onPress: AppMessage) =>
  Button(h, { onPress }).class("button").children(label);

export const locateButton = (h: H, lang: Lang, key: MessageKey) =>
  appButton(h, t(lang, key), AppMessage.ClickedLocate());
