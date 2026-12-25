// Badges (docs/gamification.md): the catalogue in data/game/badges.json. Built offline by
// `badges:build` and only read by the app, which checks each rule against local progress.
import { Schema } from "effect";
import { ButtonId } from "./buttons.ts";
import { Theme, ThemeTags } from "./game-themes.ts";
import { GeoPoint } from "./gazetteer.ts";
import { GemKind } from "./gem.ts";
import { SourceUrl } from "./source.ts";

export const GAMIFICATION_DATA_VERSION = 1;

/** Every badge id. A list in the schema, so TypeScript can demand a text for each one. */
export const BadgeId = Schema.Literals([
  "first-step",
  "walker-10",
  "walker-25",
  "walker-100",
  "hidden-corners",
  "islands",
  "villages",
  "churches",
  "schools",
  "harbours",
  "mills",
  "shops",
  "t-1808",
  "t-fires",
  "t-topelius",
  "t-seminar",
  "t-sea",
  "t-railway",
  "curious",
  "images-25",
  "names-5",
  "maps-5",
  "centuries",
  "today-3",
  "today-30",
  "reader-10",
  "reader-50",
  "streak-3",
  "streak-7",
  "photographer",
  // One per named viewpoint (`view-<viewpoint id>`, #221), and one for all of them.
  "view-storbron-sydvast",
  "view-storbron-nordvast",
  "view-alvstranden-soder-om-storbron",
  "view-storbron-vastra-brofastet",
  "view-karleksstigen",
  "view-all",
]);
export type BadgeId = typeof BadgeId.Type;

const PlaceId = Schema.NonEmptyString;
const Count = Schema.Int.check(Schema.isGreaterThan(0));

// A tagged union, like Zod's `z.discriminatedUnion("type", …)`.
export const BadgeRule = Schema.Union([
  /** Visit any `count` located places. */
  Schema.Struct({ type: Schema.Literal("places"), count: Count }),
  /** Visit `count` of these places (the list is resolved offline). */
  Schema.Struct({
    type: Schema.Literal("placesIn"),
    placeIds: Schema.Array(PlaceId),
    count: Count,
  }),
  /** Open `count` of the pages in `Badge.sourceUrls`. */
  Schema.Struct({ type: Schema.Literal("theme"), theme: Theme, count: Count }),
  /** Use `count` different buttons of this list. */
  Schema.Struct({
    type: Schema.Literal("buttons"),
    buttonIds: Schema.Array(ButtonId),
    count: Count,
  }),
  /** Open one button's answers: `count` different results ("item") or at `count` places. */
  Schema.Struct({
    type: Schema.Literal("answers"),
    buttonId: ButtonId,
    per: Schema.Literals(["item", "place"]),
    count: Count,
  }),
  Schema.Struct({ type: Schema.Literal("centuries"), centuries: Schema.Array(Schema.Int) }),
  Schema.Struct({ type: Schema.Literal("onThisDay"), days: Count }),
  Schema.Struct({ type: Schema.Literal("sources"), count: Count }),
  Schema.Struct({ type: Schema.Literal("streak"), days: Count }),
  Schema.Struct({
    type: Schema.Literal("gems"),
    count: Count,
    kinds: Schema.optionalKey(Schema.Array(GemKind)),
  }),
  Schema.Struct({ type: Schema.Literal("cameraSpot"), count: Count }),
  /** Be within `radiusM` of a named viewpoint (data/sources/viewpoints.json). */
  Schema.Struct({
    type: Schema.Literal("viewpoint"),
    viewpointId: Schema.NonEmptyString,
    location: GeoPoint,
    radiusM: Count,
  }),
  /** Earn the `viewpoint` badge of every one of these. */
  Schema.Struct({
    type: Schema.Literal("viewpoints"),
    viewpointIds: Schema.NonEmptyArray(Schema.NonEmptyString),
  }),
]);
export type BadgeRule = typeof BadgeRule.Type;

/** An old photo to show with a badge: loaded from the site, linking to its page. */
export const BadgePhoto = Schema.Struct({ sourceUrl: SourceUrl, imageUrl: SourceUrl });
export type BadgePhoto = typeof BadgePhoto.Type;

export const Badge = Schema.Struct({
  id: BadgeId,
  /** Message ids; the text lives in @tuttemuj/messages. */
  titleId: Schema.NonEmptyString,
  hintId: Schema.NonEmptyString,
  rule: BadgeRule,
  /** For `placesIn`: placeId → a page that says why the place counts. */
  sources: Schema.optionalKey(Schema.Record(Schema.String, SourceUrl)),
  /** For `theme`: the pages that count. */
  sourceUrls: Schema.optionalKey(Schema.Array(SourceUrl)),
  /** For `viewpoint`: the old photos taken there. */
  photos: Schema.optionalKey(Schema.NonEmptyArray(BadgePhoto)),
});
export type Badge = typeof Badge.Type;

/** The part of data/game/themes.json that badges need: which themes each page has. */
export const BadgeThemesFile = Schema.Struct({
  pages: ThemeTags.fields.pages,
});
export type BadgeThemesFile = typeof BadgeThemesFile.Type;
