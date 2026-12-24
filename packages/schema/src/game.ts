import { Schema } from "effect";
import { GeoPoint } from "./gazetteer.ts";
import { PlaceKind } from "./place-kind.ts";
import { SourceUrl } from "./source.ts";

/**
 * Game data (docs/gamification.md), built offline by `game:build` into `data/game/*.json`.
 * Only our own short Swedish template text, ids and links: never page text.
 */

/** Bump when the shape or the build rules of the game files change. */
export const GAME_DATA_VERSION = 2;

/** An id in data/entities/places.json (`PlaceEntity.id`). */
const PlaceId = Schema.NonEmptyString;

export const QuizKind = Schema.Literals(["when", "who", "what-was-here", "name-origin"]);
export type QuizKind = typeof QuizKind.Type;

/** One multiple-choice question at a located place. */
export const QuizQuestion = Schema.Struct({
  /** Stable: hash of kind + placeId + sourceUrl + answer. */
  id: Schema.NonEmptyString,
  kind: QuizKind,
  placeId: PlaceId,
  /** Our template text, Swedish. */
  prompt: Schema.NonEmptyString,
  answer: Schema.NonEmptyString,
  /** Wrong options, 2–3. The app mixes them with `answer`. */
  options: Schema.Array(Schema.NonEmptyString).check(Schema.isMinLength(2), Schema.isMaxLength(3)),
  /** The page the answer comes from: the reward is a link to it. */
  sourceUrl: SourceUrl,
});
export type QuizQuestion = typeof QuizQuestion.Type;

/** Where to stand to see an old photo's view ("Stå där fotografen stod"). */
export const PhotoSpot = Schema.Struct({
  id: Schema.NonEmptyString,
  /** Loaded from the site, never rehosted. */
  imageUrl: SourceUrl,
  /** The page the image is on (its `sourceUrl`). */
  pageUrl: SourceUrl,
  placeId: PlaceId,
  year: Schema.optionalKey(Schema.Int),
  spot: GeoPoint,
  bearing: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 359 }))),
  /** `camera`: a real camera point (image scenes, #100). `place`: the point of the place shown. */
  precision: Schema.Literals(["camera", "place"]),
});
export type PhotoSpot = typeof PhotoSpot.Type;

/** One thing to do at a place. */
export const Challenge = Schema.Struct({
  id: Schema.NonEmptyString,
  kind: Schema.Literals(["visit", "quiz", "guess-year", "photo-spot"]),
  placeId: PlaceId,
  /** `QuizQuestion.id` or `PhotoSpot.id`. */
  ref: Schema.optionalKey(Schema.String),
  points: Schema.Int,
  sourceUrl: SourceUrl,
});
export type Challenge = typeof Challenge.Type;

export const QuestStep = Schema.Struct({
  placeId: PlaceId,
  /** Our own short line, Swedish: how to find the place. */
  hint: Schema.NonEmptyString,
  /** Our own 1–2 sentences, Swedish, about what happened here. Never page text. */
  story: Schema.NonEmptyString,
  /** The step's question; `challenge.ref` is its id. Kept inline: quests are curated, not built. */
  question: QuizQuestion,
  challenge: Challenge,
  /** The main page, the "Läs mer" link. */
  sourceUrl: SourceUrl,
  /** Every page the step's facts come from, `sourceUrl` first. */
  sourceUrls: Schema.Array(SourceUrl).check(Schema.isMinLength(1)),
});
export type QuestStep = typeof QuestStep.Type;

export const Quest = Schema.Struct({
  id: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  theme: Schema.Literals(["1808", "fires", "topelius", "other"]),
  /** 4–6 steps, in walking order. */
  steps: Schema.Array(QuestStep),
  /** Only reviewed quests ship. */
  reviewed: Schema.Boolean,
});
export type Quest = typeof Quest.Type;

// Effect: a `Union` of structs that each have a `Literal` `type` field is a tagged union
// (Zod's `z.discriminatedUnion("type", [...])`): decoding picks the member by `type`.
export const BadgeRule = Schema.Union([
  Schema.Struct({ type: Schema.Literal("places"), count: Schema.Int }),
  Schema.Struct({ type: Schema.Literal("kind"), kind: PlaceKind }),
  Schema.Struct({ type: Schema.Literal("quest"), questId: Schema.String }),
  Schema.Struct({ type: Schema.Literal("guess-year"), within: Schema.Int, count: Schema.Int }),
]);
export type BadgeRule = typeof BadgeRule.Type;

export const Badge = Schema.Struct({
  id: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  rule: BadgeRule,
});
export type Badge = typeof Badge.Type;
