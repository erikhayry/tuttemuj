// Badge texts not translated yet: `message()` falls back to Swedish for an empty string.
import { badgesSv } from "./badges-sv.ts";

export const badgesEmpty = Object.fromEntries(
  Object.keys(badgesSv).map((key) => [key, ""]),
) as Record<keyof typeof badgesSv, string>;
