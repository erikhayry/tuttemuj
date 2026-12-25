import type { Html } from "effect/ui/html";
import { Button } from "effect/ui/kit";
import type { AppMessage } from "../message.ts";

// VIEW
// View functions are plain functions of `h` with no state of their own, like a React component
// without hooks. `Html.H<AppMessage>` is the element builder a view gets, typed by the messages
// its handlers may send. An element is `h.tag`, then attributes and handlers chained on it, then
// `.children(...)`; `false`, `null` and `undefined` children render nothing.

export type H = Html.H<AppMessage>;

/** A link that opens in a new tab, so the tool keeps its place. */
export const externalLink = (h: H, url: string, text: string) =>
  h.a.attrs({ href: url, target: "_blank", rel: "noopener" }).children(text);

// `Button` from the kit is a headless button: it renders a `<button type="button">`, sets the
// disabled state and sends `onPress` on click, Space or Enter. The classes and styles are ours.
export const appButton = (
  h: H,
  label: string,
  onPress: AppMessage,
  options: { quiet?: boolean; disabled?: boolean } = {},
) =>
  Button(h, { onPress, props: { disabled: options.disabled } })
    .class("button", options.quiet && "button-quiet")
    .children(label);
