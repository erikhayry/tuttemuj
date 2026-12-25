// The game files the web app loads from `apps/web/public/game/` (built by
// apps/web/scripts/game-data.ts from data/game and data/entities). Only what the app shows or
// checks: ids, rules, names and source URLs. No page text, no scores.
import { Schema } from "effect";
import { Badge } from "./badge.ts";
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
