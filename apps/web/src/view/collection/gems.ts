import { message as t } from "@tuttemuj/messages";
import type { Lang, Progress, WebGem } from "@tuttemuj/schema";
import { AppMessage } from "../../message.ts";
import { gemRibbon } from "../gem.ts";
import type { H } from "../shared.ts";

/** Pärlor: the gems found, newest first, each with its why-line and a link to its page. */
export const gemsPanel = (h: H, lang: Lang, progress: Progress, gems: ReadonlyArray<WebGem>) => {
  const found = gems
    .flatMap((gem) => {
      const date = progress.gemsFound[gem.id];
      return date ? [{ gem, date }] : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  if (found.length === 0) return h.p.class("muted").children(t(lang, "collection.gems.empty"));
  return h.div.class("stack").children(
    h.p.class("muted").children(t(lang, "collection.gems.count", { count: found.length })),
    h.ul.class("stack").children(
      found.map(({ gem, date }) =>
        h.li
          .key(gem.id)
          .class("card")
          .attrs({ "data-gem": "" })
          .children(
            gemRibbon(h, lang, gem),
            h.p.class("result-meta").children(t(lang, "gems.found", { date })),
            h.a
              .attrs({ href: gem.sourceUrl, target: "_blank", rel: "noopener" })
              .on("click", AppMessage.ClickedSource({ url: gem.sourceUrl }))
              .class("source-link")
              .children(t(lang, "source.read-more")),
          ),
      ),
    ),
  );
};
