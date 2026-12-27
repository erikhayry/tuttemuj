// How key landmarks look (#340), in data/derived/landmark-looks.json, built by `landmark-looks:build`
// only from our own saved words in data/derived/image-scenes.jsonl (never memory, never page text).
// `/images-describe` reads it so a building in the background can be named from what earlier rows saw.
import { Schema } from "effect";
import { SourceUrl } from "./source.ts";

export const LandmarkLook = Schema.Struct({
  /** Our own words from a row's `places[].evidence`: the part before any ";", without clauses that name a source. */
  look: Schema.NonEmptyString.check(Schema.isMaxLength(300)),
  /** The described image the words come from, to check against. */
  imageUrl: SourceUrl,
});

export const LandmarkLooks = Schema.Array(
  Schema.Struct({
    /** Gazetteer name. */
    name: Schema.NonEmptyString,
    /** How many rows recognised it in the picture (`via: "landmark"`). */
    sightings: Schema.Int.check(Schema.isGreaterThan(0)),
    looks: Schema.Array(LandmarkLook),
  }),
);
export type LandmarkLooks = typeof LandmarkLooks.Type;
