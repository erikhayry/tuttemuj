import { Schema } from "effect";
import { GazetteerKind, GeoPoint } from "./gazetteer.ts";
import { PlaceKind } from "./place-kind.ts";
import { SourceUrl } from "./source.ts";

/**
 * Game data (docs/gamification.md), built offline by `game:build` into `data/game/*.json`.
 * Only our own short Swedish template text, ids and links: never page text.
 */

/** Bump when the shape or the build rules of the game files change. */
export const GAME_DATA_VERSION = 3;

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
  /**
   * 1 easy, 2 medium, 3 hard, from fixed build rules (docs/gamification.md). The app also uses it to
   * pick a mix: data keeps every question, the app limits "när" per place when it picks.
   */
  difficulty: Schema.Literals([1, 2, 3]),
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
  /** Our own short line, Swedish. */
  hint: Schema.NonEmptyString,
  challenge: Challenge,
  sourceUrl: SourceUrl,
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

/** A group of place uses that mean (nearly) the same thing (data/sources/use-synonyms.json). */
export const UseSynonymGroup = Schema.Struct({
  /** The word shown when the group is a wrong option, e.g. "skola". */
  canonical: Schema.NonEmptyString,
  /** Other words of the group, lowercase, e.g. "folkskola", "skolhus". */
  uses: Schema.Array(Schema.NonEmptyString).check(Schema.isMinLength(1)),
});
export type UseSynonymGroup = typeof UseSynonymGroup.Type;

/** Counts for a card, so the app can show "12 sidor · 4 bilder" and rank rarity. */
export const CardFacts = Schema.Struct({
  pages: Schema.Int,
  events: Schema.Int,
  people: Schema.Int,
  uses: Schema.Int,
  photos: Schema.Int,
  questions: Schema.Int,
});
export type CardFacts = typeof CardFacts.Type;

/** One card per located place in the collection book ("Samla platser"). */
export const PlaceCard = Schema.Struct({
  placeId: PlaceId,
  name: Schema.NonEmptyString,
  kind: GazetteerKind,
  point: GeoPoint,
  facts: CardFacts,
  /**
   * Our own short Swedish line (#188): the place's description from our extractions, else its uses
   * with years, else a story pitch that names it, else a template over the counts. Never page text.
   */
  line: Schema.NonEmptyString.check(Schema.isMaxLength(140)),
  /** Where `line` comes from. */
  lineSource: Schema.Literals(["description", "uses", "pitch", "counts"]),
  /** The page the description or pitch was extracted from, to link with the line. */
  lineUrl: Schema.optionalKey(SourceUrl),
  /** First and last year of dated events at the place. */
  years: Schema.optionalKey(Schema.Struct({ from: Schema.Int, to: Schema.Int })),
  /** The best showable photo by Jev's scores: loaded from the site, linked to its page. */
  image: Schema.optionalKey(
    Schema.Struct({ imageUrl: SourceUrl, pageUrl: SourceUrl, score: Schema.Number }),
  ),
  /** Every page that mentions the place, sorted. */
  sourceUrls: Schema.Array(SourceUrl).check(Schema.isMinLength(1)),
});
export type PlaceCard = typeof PlaceCard.Type;
