import { message as t } from "@tuttemuj/messages";
import { Button } from "effect/ui/kit";
import { AppMessage } from "../message.ts";
import type { AppModel } from "../model.ts";
import type { H } from "./shared.ts";

/** The star with the number of badges earned, in the header. It opens Min samling. */
export const badgeStar = (h: H, model: AppModel) => {
  const count = Object.keys(model.progress.badges).length;
  return Button(h, { onPress: AppMessage.ClickedCollection() })
    .class("badge-star")
    .attrs({ "aria-label": t(model.lang, "game.badges.count", { count }) })
    .children(t(model.lang, "game.badges.star", { count }));
};
