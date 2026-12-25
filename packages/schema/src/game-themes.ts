import { Schema } from "effect";
import { SourceUrl } from "./source.ts";

/** Bump when the theme rules in apps/crawler/src/game/theme-rules.ts change their output. */
export const THEME_RULES_VERSION = 1;

/**
 * The six gamification themes (docs/gamification.md). `Schema.Literals` is like Zod's
 * `z.enum([...])`: the decoded type is the union of these strings.
 */
export const Theme = Schema.Literals(["1808", "fires", "topelius", "seminary", "sea", "railway"]);
export type Theme = typeof Theme.Type;

const Themes = Schema.Array(Theme).check(Schema.isMinLength(1));

/**
 * data/game/themes.json: which pages and places belong to which theme. Built offline by
 * `themes:build` from our own extracted facts (summaries, topics, events), never page text.
 * `Schema.Record(key, value)` is like Zod's `z.record(key, value)`.
 */
export const ThemeTags = Schema.Struct({
  rulesVersion: Schema.Int,
  /** sourceUrl → themes. Only pages with at least one theme are listed. */
  pages: Schema.Record(SourceUrl, Themes),
  /** Located PlaceEntity id (data/entities/places.json) → themes. */
  places: Schema.Record(Schema.String, Themes),
});
export type ThemeTags = typeof ThemeTags.Type;
