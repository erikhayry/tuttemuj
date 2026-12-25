import type {
  BadgeId,
  ButtonId,
  ButtonResult,
  ButtonResultsResponse,
  IsoDate,
  Progress,
  WebBadge,
  WebCameraPoint,
} from "@tuttemuj/schema";
import type { Spot } from "../api/services/Api.ts";
import { CAMERA_SPOT_RADIUS_M, distanceM, VISIT_RADIUS_M } from "./geo.ts";

// Pure functions `(progress, what happened) -> progress`. `update` calls them; it never edits the
// Progress by hand. Each returns the same object when nothing changed, so `update` can tell.

/** `list` with `items` added, or `list` itself when it already has them all. */
const addAll = <A>(list: ReadonlyArray<A>, items: ReadonlyArray<A>): ReadonlyArray<A> => {
  const fresh = [...new Set(items)].filter((item) => !list.includes(item));
  return fresh.length === 0 ? list : [...list, ...fresh];
};

const addKeyed = (
  map: Progress["answerPlaces"],
  key: string,
  items: ReadonlyArray<string>,
): Progress["answerPlaces"] => {
  const before = map[key] ?? [];
  const after = addAll(before, items);
  return after === before ? map : { ...map, [key]: after };
};

/** Days kept for the streak. */
const ACTIVE_DAYS_KEPT = 60;

/** Places within the visit radius count as visited, with the first day. */
export const recordVisits = (p: Progress, placeIds: ReadonlyArray<string>, today: IsoDate) => {
  const fresh = placeIds.filter((id) => !(id in p.visits));
  if (fresh.length === 0) return p;
  return { ...p, visits: { ...p.visits, ...Object.fromEntries(fresh.map((id) => [id, today])) } };
};

export const recordButton = (p: Progress, id: ButtonId): Progress => {
  const buttonsUsed = addAll(p.buttonsUsed, [id]);
  return buttonsUsed === p.buttonsUsed ? p : { ...p, buttonsUsed };
};

export const recordSource = (p: Progress, url: string): Progress => {
  const sourcesOpened = addAll(p.sourcesOpened, [url]);
  return sourcesOpened === p.sourcesOpened ? p : { ...p, sourcesOpened };
};

/** Named viewpoints the visitor stands at, from the `viewpoint` badge rules. */
export const recordViewpoints = (p: Progress, badges: ReadonlyArray<WebBadge>, at: Spot) => {
  const here = badges.flatMap(({ rule }) =>
    rule.type === "viewpoint" && distanceM(at, rule.location) <= rule.radiusM
      ? [rule.viewpointId]
      : [],
  );
  const viewpoints = addAll(p.viewpoints, here);
  return viewpoints === p.viewpoints ? p : { ...p, viewpoints };
};

/** Images whose camera point the visitor stands at, by image URL. */
export const recordCameraSpots = (
  p: Progress,
  cameras: ReadonlyArray<WebCameraPoint>,
  at: Spot,
) => {
  const here = cameras
    .filter((c) => distanceM(at, c.point) <= CAMERA_SPOT_RADIUS_M)
    .map((c) => c.imageUrl);
  const cameraSpots = addAll(p.cameraSpots, here);
  return cameraSpots === p.cameraSpots ? p : { ...p, cameraSpots };
};

/** What identifies one answer, for "open 25 old images". */
const itemKey = (r: ButtonResult): string =>
  r.button === "old-images-from-here"
    ? r.imageUrl
    : r.button === "what-happened-here" || r.button === "on-this-day"
      ? r.eventId
      : r.button === "nearby"
        ? r.placeId
        : r.sourceUrl;

const century = (r: ButtonResult): number[] =>
  (r.button === "what-happened-here" || r.button === "on-this-day") && r.year !== undefined
    ? [Math.floor(r.year / 100) * 100]
    : [];

/** The answers of one button were shown: places, items, centuries, the day and nearby visits. */
export const recordResults = (p: Progress, response: ButtonResultsResponse, today: IsoDate) => {
  const { button, results } = response;
  if (results.length === 0) return p;
  const answerPlaces = addKeyed(
    p.answerPlaces,
    button,
    results.map((r) => r.placeId),
  );
  const answerItems = addKeyed(p.answerItems, button, results.map(itemKey));
  const centuriesOpened = addAll(p.centuriesOpened, results.flatMap(century));
  const onThisDayDays =
    button === "on-this-day" ? addAll(p.onThisDayDays, [today]) : p.onThisDayDays;
  const activeDays = addAll(p.activeDays, [today]);
  const changed =
    answerPlaces !== p.answerPlaces ||
    answerItems !== p.answerItems ||
    centuriesOpened !== p.centuriesOpened ||
    onThisDayDays !== p.onThisDayDays ||
    activeDays !== p.activeDays;
  const next = changed
    ? {
        ...p,
        answerPlaces,
        answerItems,
        centuriesOpened,
        onThisDayDays,
        activeDays: activeDays.slice(-ACTIVE_DAYS_KEPT),
      }
    : p;
  // Every result carries its distance, so a place this close is a visit too.
  const near = results.filter((r) => r.distanceM <= VISIT_RADIUS_M).map((r) => r.placeId);
  return recordVisits(next, near, today);
};

export const recordBadges = (p: Progress, ids: ReadonlyArray<BadgeId>, today: IsoDate) =>
  ids.length === 0
    ? p
    : { ...p, badges: { ...p.badges, ...Object.fromEntries(ids.map((id) => [id, today])) } };

/** Gems found now, with the day. A gem found before keeps its first day. */
export const recordGems = (p: Progress, gemIds: ReadonlyArray<string>, today: IsoDate) => {
  const fresh = gemIds.filter((id) => !(id in p.gemsFound));
  if (fresh.length === 0) return p;
  return {
    ...p,
    gemsFound: { ...p.gemsFound, ...Object.fromEntries(fresh.map((id) => [id, today])) },
  };
};
