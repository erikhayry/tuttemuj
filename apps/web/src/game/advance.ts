import type { Progress } from "@tuttemuj/schema";
import { AsyncResult } from "effect/reactivity";
import type { GameFiles } from "../api/queries/GetGame.ts";
import { SaveProgress, ShowGameToast } from "../command.ts";
import type { AppModel } from "../model.ts";
import { newBadges } from "./badges.ts";
import { recordBadges, recordCameraSpots, recordViewpoints } from "./record.ts";

/**
 * One step of the progress: apply `change`, record viewpoints and camera points at the current
 * position, then any badge that is now earned. Returns the new progress and the Commands to issue:
 * save it (only when it changed) and toast new badges and gems. Pure: `update` decides, the runtime runs the Commands.
 */
export const advance = (
  model: AppModel,
  game: AsyncResult.AsyncResult<GameFiles, unknown>,
  change: (p: Progress, game: GameFiles | undefined) => Progress,
) => {
  // Before the catalogue loads there is nothing to check against; `LoadedGame` checks again.
  const files = AsyncResult.isSuccess(game) ? game.value : undefined;
  const badges = files?.badges ?? [];
  const gemKinds = new Map((files?.gems ?? []).map((g) => [g.id, g.kind]));
  const changed = change(model.progress, files);
  const placed =
    model.location._tag === "Located"
      ? recordCameraSpots(
          recordViewpoints(changed, badges, model.location.position),
          files?.cameras ?? [],
          model.location.position,
        )
      : changed;
  const earned = newBadges(badges, placed, model.today, gemKinds);
  const progress = recordBadges(placed, earned, model.today);
  if (progress === model.progress) return { progress, commands: [] };
  const gems = Object.keys(progress.gemsFound).filter((id) => !(id in model.progress.gemsFound));
  return {
    progress,
    commands: [
      SaveProgress.make({ progress }),
      // With "Visa märken och pärlor" off, progress is still kept, just quietly.
      ...(model.settings.showGame && (earned.length > 0 || gems.length > 0)
        ? [ShowGameToast.make({ badges: earned, gems, lang: model.lang })]
        : []),
    ],
  };
};
