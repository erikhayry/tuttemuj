// What `/images-describe` says one image shows: its subject, the places in it, and where the
// photographer stood (data/derived/image-scenes.jsonl). Only our own short words and derived facts:
// the image itself is never stored, and nothing is quoted from the page.
import { Schema } from "effect";
import { GeoPoint } from "./gazetteer.ts";
import { IsoDateTime, SourceUrl } from "./source.ts";

/** Must equal `version` in .claude/skills/images-describe/SKILL.md. */
export const IMAGE_DESCRIBE_VERSION = 16;

/** Our own words, kept short so they can never turn into page text. */
const Evidence = Schema.NonEmptyString.check(Schema.isMaxLength(300));

export const ImageKind = Schema.Literals([
  "photo",
  "postcard",
  "drawing",
  "map",
  "document",
  "portrait",
  "other",
]);

/**
 * Things that can be seen in the image. A fixed list (not free text) so the app and the game
 * can count and look them up: "every image with the church tower and the river".
 */
export const Landmark = Schema.Literals([
  "church",
  "tower",
  "bridge",
  "river",
  "shore",
  "sea",
  "harbour",
  "boat",
  "street",
  "square",
  "townhouse",
  "farmhouse",
  "barn",
  "mill",
  "windmill",
  "factory",
  "school",
  "railway",
  "road",
  "fence",
  "field",
  "forest",
  "park",
  "monument",
  "cemetery",
  "people",
  "horse",
  "car",
  "snow",
]);
export type Landmark = typeof Landmark.Type;

/**
 * A decade, e.g. 1920. Only when the image itself shows clues (cars, clothes, buildings). From 1500:
 * maps, drawings and boards are older than photos (an 1847 board lost its era at 1850, #273), and the
 * earliest image year in the page facts is 1539.
 */
export const ImageEra = Schema.Struct({
  decade: Schema.Int.check(
    Schema.isBetween({ minimum: 1500, maximum: 2030 }),
    Schema.isMultipleOf(10),
  ),
  evidence: Evidence,
});

/** A gazetteer place the image shows. */
export const ImageScenePlace = Schema.Struct({
  /** A gazetteer name (data/gazetteer.json), checked by `images:describe-save`. */
  name: Schema.NonEmptyString,
  /** How we know: the page ties the image to it, or it is recognised in the picture. */
  via: Schema.Literals(["page", "landmark"]),
  evidence: Evidence,
});

/**
 * Where the photographer stood and which way they looked. Only from located places identified in
 * the image (`fromPlaces`), never guessed from memory.
 */
export const ImageCamera = Schema.Struct({
  location: GeoPoint,
  /**
   * Compass direction the camera faces: 0 north, 90 east. Left out for a panorama that sweeps a wide
   * view, where the point is known but no single direction fits (#208).
   */
  // `optionalKey` is Zod's `.optional()`: the key may be missing, but not `undefined`.
  bearing: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 359 }))),
  confidence: Schema.Literals(["low", "medium", "high"]),
  /** Located gazetteer names the point and bearing are worked out from (at least one). */
  // `NonEmptyArray` is Zod's `.array().nonempty()`: decoding fails on `[]`.
  fromPlaces: Schema.NonEmptyArray(Schema.NonEmptyString),
  evidence: Evidence,
});
export type ImageCamera = typeof ImageCamera.Type;

/** A file's size in bytes and SHA-1: a derived fact, not the image. */
export const Fingerprint = Schema.Struct({
  bytes: Schema.Int.check(Schema.isGreaterThan(0)),
  sha1: Schema.String.check(Schema.isPattern(/^[0-9a-f]{40}$/)),
  /**
   * A 64-bit difference hash of the picture (#273), so copies under another name, re-encoded or
   * resized, can be pointed out (`maybeCopyOf`). Says nothing about what the picture shows.
   */
  dhash: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[0-9a-f]{16}$/))),
});

/** What Claude writes for one image in .cache/images-describe/drafts.json. */
export const ImageSceneDraft = Schema.Struct({
  url: SourceUrl,
  pageUrl: SourceUrl,
  /** Short Swedish words of our own: "Storgatan mot kyrkan, vinter". */
  subject: Schema.NonEmptyString.check(Schema.isMaxLength(120)),
  kind: ImageKind,
  era: Schema.optionalKey(ImageEra),
  /**
   * A colourised copy of an old photo (the caption says "AI-kolorering", "kolorerad", "färglagd").
   * The colours are new, so the page year counts over how old the picture looks (#148).
   */
  colourised: Schema.optionalKey(Schema.Literal(true)),
  /**
   * Made by an AI image generator, not a photo of something that was there (#273): a picture the page
   * calls AI-generated. No camera point and no era: nothing in it is evidence.
   */
  aiGenerated: Schema.optionalKey(Schema.Literal(true)),
  /**
   * A mirror-image scan (#340): left and right are swapped (text reads backwards, a known street
   * runs the wrong way). The camera may keep its point but never a bearing; the builders drop one.
   */
  mirrored: Schema.optionalKey(Schema.Literal(true)),
  /**
   * The picture clearly contradicts the page's year for it (#362): an old photo reprinted in a newer
   * article, or a date stamp in the picture. Set even when `era` is left out; the builders then drop
   * the page year, as for an era clash (`pageYearClashes`).
   */
  yearMismatch: Schema.optionalKey(Schema.Literal(true)),
  places: Schema.Array(ImageScenePlace),
  camera: Schema.optionalKey(ImageCamera),
  landmarks: Schema.Array(Landmark),
  /** A "gem" for the badges and photo hunts (#196, #208): an especially interesting, sharp old photo. */
  gem: Schema.optionalKey(Schema.Literal(true)),
  /** Why it is a gem, in our own words (never the caption). Only with `gem`. */
  gemReason: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(160))),
  /**
   * The same picture as this already described image, shown on another page (#213). The row copies
   * that description, so both pages link to it. Set by hand when the picture is clearly the same.
   */
  sameAs: Schema.optionalKey(SourceUrl),
});
export type ImageSceneDraft = typeof ImageSceneDraft.Type;

/** One row of data/derived/image-scenes.jsonl: a draft plus what `images:describe-save` adds. */
// `.fields` is the struct's field map, so spreading it is like Zod's `.extend()`: same fields, plus more.
export const ImageScene = Schema.Struct({
  ...ImageSceneDraft.fields,
  skillVersion: Schema.Int.check(Schema.isGreaterThan(0)),
  describedAt: IsoDateTime,
  /** The fetched file's size and SHA-1, to spot byte-identical copies on other pages (#213). */
  fingerprint: Schema.optionalKey(Fingerprint),
});
export type ImageScene = typeof ImageScene.Type;

/** One image handed out by `images:describe-next` (.cache/images-describe/batch.json). No page text. */
export const ImageDescribeTask = Schema.Struct({
  url: SourceUrl,
  pageUrl: SourceUrl,
  /** The temporary JPEG, deleted by `images:describe-save`. */
  jpgPath: Schema.String,
  fingerprint: Schema.optionalKey(Fingerprint),
  /**
   * Set when the file is byte-identical to an image already described: `images:describe-save`
   * copies that row instead of waiting for a draft (#213).
   */
  copyOf: Schema.optionalKey(SourceUrl),
  /** The caption, title or file name hints at a colourised copy ("kolorerad", "AI", "…c.jpg"). */
  colourHint: Schema.optionalKey(Schema.Literal(true)),
  /** The hint comes only from the file name ending in "c": weak, so the save step only mentions it (#319). */
  colourHintByName: Schema.optionalKey(Schema.Literal(true)),
});
export type ImageDescribeTask = typeof ImageDescribeTask.Type;
