import type { BadgeId, GemKind, Progress, WebBadge } from "@tuttemuj/schema";
import { Match } from "effect";
import { streak } from "./dates.ts";

// Badge checks: each rule in data/game/badges.json is a question about the local Progress. They
// run on the phone after every change; nothing is asked of the server.

const countIn = (wanted: ReadonlyArray<string>, have: ReadonlySet<string>) =>
  wanted.reduce((n, id) => (have.has(id) ? n + 1 : n), 0);

/** Does `progress` meet the badge's rule today? */
export const isEarned = (
  badge: WebBadge,
  progress: Progress,
  today: string,
  gemKinds: ReadonlyMap<string, GemKind>,
): boolean =>
  // `Match.discriminatorsExhaustive("type")` is a `switch` on `rule.type` that fails to compile
  // when a new rule type is added and not handled here.
  Match.value(badge.rule).pipe(
    Match.discriminatorsExhaustive("type")({
      places: ({ count }) => Object.keys(progress.visits).length >= count,
      placesIn: ({ placeIds, count }) =>
        countIn(placeIds, new Set(Object.keys(progress.visits))) >= count,
      // A theme badge carries the pages that count; opening them on the site is what counts.
      theme: ({ count }) =>
        countIn(badge.sourceUrls ?? [], new Set(progress.sourcesOpened)) >= count,
      buttons: ({ buttonIds, count }) => countIn(buttonIds, new Set(progress.buttonsUsed)) >= count,
      answers: ({ buttonId, per, count }) =>
        ((per === "item" ? progress.answerItems : progress.answerPlaces)[buttonId]?.length ?? 0) >=
        count,
      centuries: ({ centuries }) => centuries.every((c) => progress.centuriesOpened.includes(c)),
      onThisDay: ({ days }) => progress.onThisDayDays.length >= days,
      sources: ({ count }) => progress.sourcesOpened.length >= count,
      streak: ({ days }) => streak(progress.activeDays, today) >= days,
      // With `kinds`, every kind must be among the gems found ("a story, a photo and a fact").
      gems: ({ count, kinds }) => {
        const found = Object.keys(progress.gemsFound);
        const foundKinds = new Set(found.map((id) => gemKinds.get(id)));
        return found.length >= count && (kinds ?? []).every((k) => foundKinds.has(k));
      },
      // Camera points come from public/game/cameras.json; `advance` records the ones stood at.
      cameraSpot: ({ count }) => progress.cameraSpots.length >= count,
      viewpoint: ({ viewpointId }) => progress.viewpoints.includes(viewpointId),
      viewpoints: ({ viewpointIds }) =>
        viewpointIds.every((id) => progress.viewpoints.includes(id)),
    }),
  );

/** The badges `progress` has just earned: met now, not recorded yet. */
export const newBadges = (
  badges: ReadonlyArray<WebBadge>,
  progress: Progress,
  today: string,
  gemKinds: ReadonlyMap<string, GemKind>,
): ReadonlyArray<BadgeId> =>
  badges
    .filter((b) => !(b.id in progress.badges) && isEarned(b, progress, today, gemKinds))
    .map((b) => b.id);
