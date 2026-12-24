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
 * The part of an image scene (data/derived/image-scenes.jsonl, #131) that gems use: where the
 * photographer stood. Other fields are ignored, so this works before that schema is merged.
 */
export const SceneCameraPoint = Schema.Struct({
  url: SourceUrl,
  pageUrl: SourceUrl,
  camera: Schema.optionalKey(Schema.Struct({ location: GeoPoint })),
});
export type SceneCameraPoint = typeof SceneCameraPoint.Type;
