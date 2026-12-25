import { message as t } from "@tuttemuj/messages";
import type { Lang, Progress } from "@tuttemuj/schema";
import type { H } from "../shared.ts";

/** Pärlor: the gems found. Gem details arrive with the gem file (#111, part 3). */
export const gemsPanel = (h: H, lang: Lang, progress: Progress) => {
  const count = Object.keys(progress.gemsFound).length;
  return count === 0
    ? h.p.class("muted").children(t(lang, "collection.gems.empty"))
    : h.p.class("muted").children(t(lang, "collection.gems.count", { count }));
};
