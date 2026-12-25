// Badge texts not translated yet: `message()` falls back to Swedish for an empty string.
import { badgesSv } from "./badges-sv.ts";
import { gameSv } from "./game-sv.ts";

const empty = <K extends string>(catalog: Record<K, string>) =>
  Object.fromEntries(Object.keys(catalog).map((key) => [key, ""])) as Record<K, string>;

export const badgesEmpty = empty(badgesSv);
/** The gamification UI texts, not translated yet either. */
export const gameEmpty = empty(gameSv);
