import { message as t } from "@tuttemuj/messages";
import { AsyncResult } from "effect/reactivity";
import { Tabs } from "effect/ui/kit";
import { AppDef } from "../../definition.ts";
import { streak } from "../../game/dates.ts";
import { AppMessage } from "../../message.ts";
import { type AppModel, CollectionTab } from "../../model.ts";
import { appButton, loading, notice } from "../shared.ts";
import { badgesPanel } from "./badges.ts";
import { gemsPanel } from "./gems.ts";
import { placesPanel } from "./places.ts";

// Min samling (docs/gamification.md, "Collection and streaks"): Platser, Pärlor and Märken as
// tabs. `Tabs` from the kit is headless and controlled: the active tab is `collectionTab` in our
// Model (passed as `value`), and a click comes back as `Selected`, which we turn into our own
// message. The kit adds the ARIA roles, ids and arrow-key focus; the markup and styles are ours.

export const collectionView = AppDef.fragment((h, model: AppModel) => {
  const { lang, progress } = model;
  const days = streak(progress.activeDays, model.today);
  return h.section.class("stack").children(
    appButton(h, `← ${t(lang, "nav.back")}`, AppMessage.ClickedCloseCollection()).class(
      "link-button",
    ),
    h.h2.class("section-title").children(t(lang, "collection.title")),
    // The streak is a small number, never a warning (docs/gamification.md).
    days > 0 && h.p.class("muted", "streak").children(t(lang, "collection.streak", { days })),
    AsyncResult.match(h.queries.game, {
      onInitial: () => loading(h, lang),
      onFailure: () => notice(h, lang, "status.error"),
      onSuccess: ({ value: game }) =>
        Tabs(h, {
          props: {
            value: model.collectionTab,
            tabs: CollectionTab.literals.map((value) => ({ value })),
          },
          onEmit: {
            // The kit types a tab value as a string; ours are only the three literals above.
            Selected: ({ value }) =>
              AppMessage.SelectedCollectionTab({ tab: value as CollectionTab }),
          },
          view: (tabs) =>
            tabs
              .root(h.div.class("collection"))
              .children(
                tabs
                  .list(h.div.class("tab-list"))
                  .children(
                    CollectionTab.literals.map((value) =>
                      tabs
                        .tab({ element: h.button.class("tab"), value })
                        .children(t(lang, `collection.tab.${value}`)),
                    ),
                  ),
                tabs
                  .panel({ element: h.div.class("tab-panel"), value: "places" })
                  ?.children(placesPanel(h, lang, progress, game.places)),
                tabs
                  .panel({ element: h.div.class("tab-panel"), value: "gems" })
                  ?.children(gemsPanel(h, lang, progress, game.gems)),
                tabs
                  .panel({ element: h.div.class("tab-panel"), value: "badges" })
                  ?.children(badgesPanel(h, lang, progress, game.badges)),
              ),
        }),
    }),
  );
});
