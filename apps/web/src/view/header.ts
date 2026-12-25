import { message as t } from "@tuttemuj/messages";
import type { AppModel } from "../model.ts";
import type { H } from "./shared.ts";

/** The star with the number of badges earned, in the header. Min samling opens from here later. */
export const badgeStar = (h: H, model: AppModel) => {
  const count = Object.keys(model.progress.badges).length;
  return h.p
    .class("badge-star")
    .attrs({ "aria-label": t(model.lang, "game.badges.count", { count }) })
    .children(t(model.lang, "game.badges.star", { count }));
};
