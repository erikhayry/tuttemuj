// The hand list of badges. Place and page lists are filled in by `resolve.ts`.
import { type BadgeId, type BadgeRule, ButtonId, type PlaceEntity } from "@tuttemuj/schema";

/**
 * How close counts as standing at a viewpoint (#221): room for phone GPS error, while keeping the
 * spots separate.
 */
export const VIEWPOINT_BADGE_RADIUS_M = 30;

/** How the places of a `placesIn` badge are picked. */
export type Selector =
  | { by: "kind"; kinds: readonly PlaceEntity["kind"][] }
  | { by: "use"; uses: readonly string[] }
  | { by: "maxPages"; pages: number };

/** The rules written out by hand; the others have parts that are filled in from data. */
export type ListedRule = Exclude<BadgeRule, { type: "placesIn" | "viewpoint" | "viewpoints" }>;

export type BadgeSpec = { id: BadgeId } & (
  | { rule: ListedRule }
  | { select: Selector; count: number }
  /** A named viewpoint, or all of them: filled in from data/sources/viewpoints.json. */
  | { viewpoint: string }
  | { allViewpoints: true }
);

export const BADGE_SPECS: readonly BadgeSpec[] = [
  { id: "first-step", rule: { type: "places", count: 1 } },
  { id: "walker-10", rule: { type: "places", count: 10 } },
  { id: "walker-25", rule: { type: "places", count: 25 } },
  { id: "walker-100", rule: { type: "places", count: 100 } },
  { id: "hidden-corners", select: { by: "maxPages", pages: 2 }, count: 5 },
  { id: "islands", select: { by: "kind", kinds: ["island"] }, count: 3 },
  { id: "villages", select: { by: "kind", kinds: ["village", "district"] }, count: 3 },
  { id: "churches", select: { by: "use", uses: ["kyrka"] }, count: 3 },
  {
    id: "schools",
    select: {
      by: "use",
      uses: ["skola", "folkskola", "folkhögskola", "konstskola", "gymnasium", "seminarium"],
    },
    count: 5,
  },
  {
    id: "harbours",
    select: { by: "use", uses: ["hamn", "skeppsvarv", "varv", "båtvarv"] },
    count: 3,
  },
  { id: "mills", select: { by: "use", uses: ["kvarn", "såg", "sågverk"] }, count: 3 },
  {
    id: "shops",
    select: { by: "use", uses: ["butik", "affär", "handelsbod", "bank", "kafé", "café"] },
    count: 5,
  },
  { id: "t-1808", rule: { type: "theme", theme: "1808", count: 5 } },
  { id: "t-fires", rule: { type: "theme", theme: "fires", count: 5 } },
  { id: "t-topelius", rule: { type: "theme", theme: "topelius", count: 5 } },
  { id: "t-seminar", rule: { type: "theme", theme: "seminary", count: 5 } },
  { id: "t-sea", rule: { type: "theme", theme: "sea", count: 5 } },
  { id: "t-railway", rule: { type: "theme", theme: "railway", count: 5 } },
  { id: "curious", rule: { type: "buttons", buttonIds: ButtonId.literals, count: 10 } },
  {
    id: "images-25",
    rule: { type: "answers", buttonId: "old-images-from-here", per: "item", count: 25 },
  },
  { id: "names-5", rule: { type: "answers", buttonId: "why-the-name", per: "place", count: 5 } },
  { id: "maps-5", rule: { type: "answers", buttonId: "old-maps", per: "place", count: 5 } },
  { id: "centuries", rule: { type: "centuries", centuries: [1600, 1700, 1800, 1900] } },
  { id: "today-3", rule: { type: "onThisDay", days: 3 } },
  { id: "today-30", rule: { type: "onThisDay", days: 30 } },
  { id: "reader-10", rule: { type: "sources", count: 10 } },
  { id: "reader-50", rule: { type: "sources", count: 50 } },
  { id: "streak-3", rule: { type: "streak", days: 3 } },
  { id: "streak-7", rule: { type: "streak", days: 7 } },
  { id: "photographer", rule: { type: "cameraSpot", count: 1 } },
  { id: "view-storbron-sydvast", viewpoint: "storbron-sydvast" },
  { id: "view-storbron-nordvast", viewpoint: "storbron-nordvast" },
  { id: "view-alvstranden-soder-om-storbron", viewpoint: "alvstranden-soder-om-storbron" },
  { id: "view-storbron-vastra-brofastet", viewpoint: "storbron-vastra-brofastet" },
  { id: "view-karleksstigen", viewpoint: "karleksstigen" },
  { id: "view-all", allViewpoints: true },
];
