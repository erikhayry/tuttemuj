import { Schema } from "effect";
import { GazetteerKind, GeoPoint } from "./gazetteer.ts";
import { IsoDateTime } from "./source.ts";

const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/**
 * How many derived facts the analysed pages hold about one place. Counted from page mentions that
 * match the place entity by name (data/pages/** + data/entities/places.json).
 */
export const PlaceFactCounts = Schema.Struct({
  /** Pages that mention the place (the entity's `pages`). */
  pages: Count,
  /** Events whose `places` name the place. */
  events: Count,
  /** Of those, events with month and day (v1 button "Hände på dagens datum"). */
  eventsWithDay: Count,
  /** Person–place relations (lived, owned, built, ran, worked, born, died). */
  relations: Count,
  /** Place uses ("apotek", "skola"…). */
  uses: Count,
  /** Image facts that say an image shows the place. */
  images: Count,
  /** Pages of type "story" that mention the place. */
  stories: Count,
  /** 1 when some page explains the name, else 0. */
  nameOrigin: Count,
  /** events + relations + uses + images + stories + nameOrigin: the ranking key. */
  total: Count,
});
export type PlaceFactCounts = typeof PlaceFactCounts.Type;

/** One place in data/derived/top-places.json: a candidate for the game and the 3D world. */
export const TopPlace = Schema.Struct({
  /** `PlaceEntity.id` in data/entities/places.json. */
  id: Schema.String,
  name: Schema.NonEmptyString,
  kind: GazetteerKind,
  /** Missing while the place has no coordinates yet. */
  location: Schema.optionalKey(GeoPoint),
  facts: PlaceFactCounts,
  /** Distinct source pages behind the facts and mentions (every fact links to one). */
  sourceUrls: Count,
});
export type TopPlace = typeof TopPlace.Type;

/** data/derived/top-places.json, rebuilt by `pnpm --filter @tuttemuj/crawler places:top`. */
export const TopPlaces = Schema.Struct({
  generatedAt: IsoDateTime,
  /** Places ranked by `facts.total`, then by pages. */
  places: Schema.Array(TopPlace),
});
export type TopPlaces = typeof TopPlaces.Type;
