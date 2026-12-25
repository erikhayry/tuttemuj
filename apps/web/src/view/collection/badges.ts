import { message as t } from "@tuttemuj/messages";
import type { Lang, Progress, WebBadge } from "@tuttemuj/schema";
import type { H } from "../shared.ts";

/**
 * Märken: every badge in the catalogue. Earned ones in colour with the day; the others grey, with
 * the rule as a hint. `data-earned` is for the stylesheet, not a utility class.
 */
export const badgesPanel = (
  h: H,
  lang: Lang,
  progress: Progress,
  badges: ReadonlyArray<WebBadge>,
) => {
  const earned = badges.filter((b) => b.id in progress.badges).length;
  // Earned first, then catalogue order.
  const sorted = [...badges].sort(
    (a, b) => Number(b.id in progress.badges) - Number(a.id in progress.badges),
  );
  return h.div.class("stack").children(
    h.p
      .class("muted")
      .children(t(lang, "collection.badges.count", { earned, total: badges.length })),
    h.ul.class("badge-list").children(
      sorted.map((badge) => {
        const date = progress.badges[badge.id];
        return h.li
          .key(badge.id)
          .class("badge-item")
          .attrs({ "data-earned": date ? "" : undefined })
          .children(
            h.span.class("badge-icon").attrs({ "aria-hidden": "true" }).children("★"),
            h.div(
              h.p.class("badge-title").children(t(lang, `badges.${badge.id}.title`)),
              h.p
                .class("badge-hint")
                .children(
                  date
                    ? t(lang, "collection.badge.earned", { date })
                    : t(lang, `badges.${badge.id}.hint`),
                ),
            ),
          );
      }),
    ),
  );
};
