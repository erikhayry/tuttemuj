import { Schema } from "effect";
import { GeoPoint } from "./gazetteer.ts";
import { SourceUrl } from "./source.ts";

/**
 * Gems (pärlor) for the gamification layer (docs/gamification.md): a located, rarely seen story,
 * old photo or fact with a high offline score. Built by `gems:build` into data/game/gems.json.
 */
export const GemKind = Schema.Literals(["story", "photo", "fact"]);
export type GemKind = typeof GemKind.Type;

/** 6–7 vanlig, 8–9 sällsynt, 10 legendarisk. */
export const GemRarity = Schema.Literals(["vanlig", "sällsynt", "legendarisk"]);
export type GemRarity = typeof GemRarity.Type;

/** A place entity id, as in data/entities/places.json. */
export const PlaceId = Schema.String.check(Schema.isPattern(/^[a-z0-9]+(-[a-z0-9]+)*$/));

export const GemScore = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 10 }));

/** One reason a candidate got points, e.g. `{ label: "år före 1900", points: 4 }`. */
export const GemScorePart = Schema.Struct({
  label: Schema.NonEmptyString,
  points: Schema.Int,
});
export type GemScorePart = typeof GemScorePart.Type;

// The fields every gem and candidate share. Spreading a plain object of fields into several
// `Schema.Struct`s is the Effect way to share fields (like Zod's `.extend()` or `.pick()`).
const GemFields = {
  kind: GemKind,
  placeId: PlaceId,
  /** The place point, or the camera point for photo gems that have one. */
  point: GeoPoint,
  sourceUrl: SourceUrl,
  /** Loaded from the site, never rehosted. Photo gems only. */
  imageUrl: Schema.optionalKey(SourceUrl),
  /** Photo gems taken from a named viewpoint (data/sources/viewpoints.json, #219). */
  viewpointId: Schema.optionalKey(PlaceId),
  /** Our own short Swedish: a template or the pitch/summary we wrote. Never page text. */
  why: Schema.NonEmptyString,
  score: GemScore,
};

/** A scored candidate before selection, with its score breakdown (for docs/gems-top50.md). */
export const GemCandidate = Schema.Struct({
  ...GemFields,
  parts: Schema.Array(GemScorePart),
});
export type GemCandidate = typeof GemCandidate.Type;

/** One gem in data/game/gems.json. */
export const Gem = Schema.Struct({
  /** Stable hash of kind + placeId + sourceUrl (+ imageUrl). */
  id: Schema.NonEmptyString,
  ...GemFields,
  rarity: GemRarity,
  /** Set by the owner after review. Only reviewed gems ship. */
  reviewed: Schema.Boolean,
});
export type Gem = typeof Gem.Type;

/**
 * An owner verdict on one gem (data/sources/gem-reviews.json, #203). `gems:build` applies it: `drop`
 * removes the gem (the next-best candidate may take its slot), `keep` ships it as it is, `edit` ships
 * it with the owner's `why`. Kept and edited gems get `reviewed: true`.
 */
// `Schema.Union` of structs tagged by `verdict` is like Zod's `z.discriminatedUnion("verdict", …)`:
// TypeScript narrows on `review.verdict`, and only `edit` may (and must) carry a new `why`.
export const GemReview = Schema.Union([
  Schema.Struct({ id: Schema.NonEmptyString, verdict: Schema.Literals(["keep", "drop"]) }),
  Schema.Struct({
    id: Schema.NonEmptyString,
    verdict: Schema.Literal("edit"),
    /** Our own short Swedish, never page text. */
    why: Schema.NonEmptyString.check(Schema.isMaxLength(200)),
  }),
]);
export type GemReview = typeof GemReview.Type;

/** data/sources/gem-reviews.json, hand-edited by the owner. */
export const GemReviews = Schema.Array(GemReview);
