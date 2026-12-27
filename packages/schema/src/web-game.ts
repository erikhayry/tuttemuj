// The game files the web app loads from `apps/web/public/game/` (built by
// apps/web/scripts/game-data.ts from data/game and data/entities). Only what the app shows or
// checks: ids, rules, names and source URLs. No page text, no scores.
import { Schema } from "effect";
import { Badge } from "./badge.ts";
import { Gem } from "./gem.ts";
import { ImageCamera, ImageSceneDraft } from "./image-scene.ts";
import { SourceUrl } from "./source.ts";

/**
 * One badge as the web app gets it (`apps/web/public/game/badges.json`): only what the app needs to
 * check the rule. The texts are message ids (`badges.<id>.title`), the place lists are resolved.
 */
export const WebBadge = Schema.Struct({
  id: Badge.fields.id,
  rule: Badge.fields.rule,
  sourceUrls: Badge.fields.sourceUrls,
});
export type WebBadge = typeof WebBadge.Type;

export const WebBadges = Schema.Array(WebBadge);

/** A located place, for the Platser list in Min samling: our name for it and its main page. */
export const WebPlace = Schema.Struct({ name: Schema.NonEmptyString, mainPage: SourceUrl });
export type WebPlace = typeof WebPlace.Type;

/** placeId → place. */
export const WebPlaces = Schema.Record(Schema.String, WebPlace);
export type WebPlaces = typeof WebPlaces.Type;

/** A gem as the web app gets it: where it is, what it links to and our own short why-line. */
export const WebGem = Schema.Struct({
  id: Gem.fields.id,
  kind: Gem.fields.kind,
  placeId: Gem.fields.placeId,
  point: Gem.fields.point,
  sourceUrl: Gem.fields.sourceUrl,
  imageUrl: Gem.fields.imageUrl,
  why: Gem.fields.why,
  rarity: Gem.fields.rarity,
});
export type WebGem = typeof WebGem.Type;

export const WebGems = Schema.Array(WebGem);

/**
 * Where a photographer stood (`camera` in data/derived/image-scenes.jsonl), for the `photographer`
 * badge: the point, the way they looked, the image and its page. No subject or evidence text.
 */
export const WebCameraPoint = Schema.Struct({
  point: ImageCamera.fields.location,
  bearing: ImageCamera.fields.bearing,
  imageUrl: ImageSceneDraft.fields.url,
  pageUrl: ImageSceneDraft.fields.pageUrl,
});
export type WebCameraPoint = typeof WebCameraPoint.Type;

export const WebCameraPoints = Schema.Array(WebCameraPoint);

/**
 * A located place for the dev map in `vite dev` (apps/web/src/dev): id, name and point. Served by
 * the dev server only (`/__dev/places.json`, apps/web/scripts/dev-places.ts), never built.
 */
export const DevPlace = Schema.Struct({
  id: Schema.String,
  name: Schema.NonEmptyString,
  lat: Schema.Number,
  lng: Schema.Number,
});
export type DevPlace = typeof DevPlace.Type;

export const DevPlaces = Schema.Array(DevPlace);
