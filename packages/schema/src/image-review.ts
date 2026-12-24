import { Schema } from "effect";
import { IsoDateTime, SourceUrl } from "./source.ts";

/**
 * Claude's answer for one image Jev was unsure about (`needsImageReview`, #117): the same four
 * questions as Jev (docs/images.md), but settled yes or no after looking at the image once. Stored in
 * data/sources/image-reviews.json and preferred over Jev's scores by `isShowableImage`.
 */
export const ImageReviewDraft = Schema.Struct({
  url: SourceUrl,
  photo: Schema.Boolean,
  buildingVisible: Schema.Boolean,
  peopleVisible: Schema.Boolean,
  peopleSubject: Schema.Boolean,
  /** A "gem" for gamification (#196): an especially interesting, good-quality old photo. */
  gem: Schema.optionalKey(Schema.Literal(true)),
  /** Why it is a gem, in our own words (never the caption). Only with `gem`. */
  gemReason: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(160))),
});
export type ImageReviewDraft = typeof ImageReviewDraft.Type;

// `Schema.Struct({...ImageReviewDraft.fields, ...})` is Zod's `.extend()`: the draft plus a time.
export const ImageReview = Schema.Struct({ ...ImageReviewDraft.fields, reviewedAt: IsoDateTime });
export type ImageReview = typeof ImageReview.Type;

/** data/sources/image-reviews.json: one review per image URL, sorted by URL. */
export const ImageReviews = Schema.Array(ImageReview);

/** One image handed out by `images:review-next`, deleted by `images:review-save`. */
export const ImageReviewTask = Schema.Struct({
  url: SourceUrl,
  pageUrl: SourceUrl,
  jpgPath: Schema.String,
});
export type ImageReviewTask = typeof ImageReviewTask.Type;
