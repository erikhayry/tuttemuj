import { message as t } from "@tuttemuj/messages";
import type { Lang, WebGem } from "@tuttemuj/schema";
import { AsyncResult } from "effect/reactivity";
import { AppDef } from "../definition.ts";
import { gemNearby } from "../game/gems.ts";
import type { AppModel } from "../model.ts";
import type { H } from "./shared.ts";

/** The gems, once the game files have loaded; none before. */
export const loadedGems = (
  game: AsyncResult.AsyncResult<{ gems: ReadonlyArray<WebGem> }, unknown>,
) => (AsyncResult.isSuccess(game) ? game.value.gems : []);

/** "Det finns en pärla i närheten": an unfound gem within 200 m. No arrow, no distance. */
export const gemHint = AppDef.fragment((h, model: AppModel) => {
  if (model.location._tag !== "Located" || !model.settings.showGame) return null;
  return gemNearby(loadedGems(h.queries.game), model.progress, model.location.position)
    ? h.p.class("gem-hint").children(t(model.lang, "gems.nearby"))
    : null;
});

/**
 * The "Pärla" ribbon on a result that holds a gem, with its kind, rarity and our why-line. The
 * why-line is left out when the card already says the same (a fact gem is often the name origin).
 */
export const gemRibbon = (h: H, lang: Lang, gem: WebGem, shownText = "") =>
  h.div
    .class("gem")
    .attrs({ "data-rarity": gem.rarity })
    .children(
      h.p
        .class("gem-ribbon")
        .children(
          `${t(lang, "gems.ribbon")} · ${t(lang, `gems.kind.${gem.kind}`)} · ${t(lang, `gems.rarity.${gem.rarity}`)}`,
        ),
      gem.why !== shownText && h.p.class("gem-why").children(gem.why),
    );
