import { message as t } from "@tuttemuj/messages";
import type { ButtonResult } from "@tuttemuj/schema";
import { AsyncResult } from "effect/reactivity";
import { AppDef } from "../definition.ts";
import { gemOf } from "../game/gems.ts";
import { AppMessage } from "../message.ts";
import { type AppModel, Location } from "../model.ts";
import { collectionView } from "./collection/collection.ts";
import { gemHint, loadedGems } from "./gem.ts";
import { resultView } from "./result.ts";
import { settingsView } from "./settings.ts";
import { appButton, buttonKey, loading, locateButton, notice } from "./shared.ts";

// A fragment is a piece of one component's view, typed against its definition, so it can read the
// query results on `h.queries`. Each query result is an `AsyncResult` (Initial, Success, Failure):
// like `{ data, isLoading, error }` in React Query, but one value that is in one state at a time.

const resultsView = AppDef.fragment((h, model: AppModel) => {
  const { lang } = model;
  const cards = (results: readonly ButtonResult[]) =>
    h.ul
      .class("stack")
      .children(
        results.map((r) =>
          resultView(
            h,
            lang,
            r,
            model.location._tag === "Located" && model.settings.showGame
              ? gemOf(loadedGems(h.queries.game), r, model.location.position)
              : undefined,
          ),
        ),
      );
  // The API sends answers about a whole village or district last (#412). They get a heading of
  // their own, so the visitor can tell them from what happened on this spot.
  const resultList = (results: readonly ButtonResult[]) => {
    const here = results.filter((r) => r.extent !== "wide");
    const wide = results.filter((r) => r.extent === "wide");
    return h.div
      .class("stack")
      .children(
        here.length > 0 && cards(here),
        wide.length > 0 && h.h3.class("section-title").children(t(lang, "results.wide")),
        wide.length > 0 && cards(wide),
      );
  };
  return h.section.class("stack").children(
    appButton(h, `← ${t(lang, "nav.back")}`, AppMessage.ClickedBack()).class("link-button"),
    h.h2.class("section-title").children(model.selected ? t(lang, buttonKey(model.selected)) : ""),
    AsyncResult.match(h.queries.results, {
      onInitial: () => loading(h, lang),
      onFailure: () => notice(h, lang, "status.error"),
      onSuccess: ({ value }) =>
        value.results.length === 0 ? notice(h, lang, "results.empty") : resultList(value.results),
    }),
  );
});

const buttonsView = AppDef.fragment((h, model: AppModel) => {
  const { lang } = model;
  return AsyncResult.match(h.queries.buttons, {
    onInitial: () => loading(h, lang),
    // Locating again gives the query new args (or the same ones after a pause), so it fetches again.
    onFailure: () => notice(h, lang, "status.error", [locateButton(h, lang, "location.retry")]),
    onSuccess: ({ value }) =>
      value.buttons.length === 0
        ? notice(h, lang, "status.nothing-here")
        : h.ul.class("stack").children(
            // `key` tells the renderer which row is which when the list changes, like React's `key`.
            value.buttons.map((b) =>
              h.li
                .key(b.button)
                .children(
                  appButton(
                    h,
                    t(lang, buttonKey(b.button)),
                    AppMessage.ClickedButton({ id: b.button }),
                  ),
                ),
            ),
          ),
  });
});

/** What to show under the heading, depending on where we are. */
export const body = AppDef.fragment((h, model: AppModel) => {
  const { lang } = model;
  if (model.screen === "collection") return collectionView(h, model);
  if (model.screen === "settings") return settingsView(h, model);
  if (model.selected) return resultsView(h, model);
  return Location.match(model.location, {
    Idle: () =>
      notice(h, lang, "location.explain", [
        h.div.class("notice-action").children(locateButton(h, lang, "location.allow")),
      ]),
    Locating: () => loading(h, lang),
    Failed: ({ reason }) =>
      notice(h, lang, reason === "denied" ? "location.denied.help" : "location.unavailable", [
        h.div.class("notice-action").children(locateButton(h, lang, "location.retry")),
      ]),
    Located: () => h.div.class("stack").children(gemHint(h, model), buttonsView(h, model)),
  });
});
