import type { Progress } from "@tuttemuj/schema";
import { AsyncResult } from "effect/reactivity";
import type { GameFiles } from "../api/queries/GetGame.ts";
import { SaveProgress, ShowBadgeToast } from "../command.ts";
import type { AppModel } from "../model.ts";
import { newBadges } from "./badges.ts";
import { recordBadges, recordViewpoints } from "./record.ts";

/**
 * One step of the progress: apply `change`, record viewpoints at the current position, then any
 * badge that is now earned. Returns the new progress and the Commands to issue: save it (only when
 * it changed) and toast the new badges. Pure: `update` decides, the runtime runs the Commands.
 */
export const advance = (
  model: AppModel,
  game: AsyncResult.AsyncResult<GameFiles, unknown>,
  change: (p: Progress) => Progress,
) => {
  // Before the catalogue loads there is nothing to check against; `LoadedGame` checks again.
  const badges = AsyncResult.isSuccess(game) ? game.value.badges : [];
  const changed = change(model.progress);
  const placed =
    model.location._tag === "Located"
      ? recordViewpoints(changed, badges, model.location.position)
      : changed;
  const earned = newBadges(badges, placed, model.today);
  const progress = recordBadges(placed, earned, model.today);
  if (progress === model.progress) return { progress, commands: [] };
  return {
    progress,
    commands: [
      SaveProgress.make({ progress }),
      ...(earned.length > 0 ? [ShowBadgeToast.make({ ids: earned, lang: model.lang })] : []),
    ],
  };
};
