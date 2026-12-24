import type { GazetteerEntry } from "@tuttemuj/schema";
import { normalizeName } from "../gazetteer/build.ts";

// "Södra tullhuset" is another building than "tullhuset" (the northern one).
const DIRECTIONS = ["norra", "södra", "östra", "västra"];

/**
 * Drop generic alternates ("mejeriet", "tullhuset") from a mention whose own name ties it to
 * another village than the town, or to one side of it. The page extractor often writes
 * "Kovjoki mejeri" with the alternate "Mejeriet"; without this, that page would also join the
 * town's dairy.
 * See docs/data/generic-place-names.md.
 */
export function genericAlternateFilter(
  entries: readonly GazetteerEntry[],
  genericNames: readonly string[],
): (names: string[]) => string[] {
  const generic = new Set(genericNames.map(normalizeName));
  const villages = entries
    .filter((e) => e.kind === "village")
    .flatMap((e) => [e.name, ...(e.alternateNames ?? [])].map(normalizeName))
    .filter((v) => v !== "nykarleby");
  // " kovjoki station " contains " kovjoki "; the "s" form catches genitives like "jeppos kyrka".
  const qualified = (name: string): boolean =>
    DIRECTIONS.some((d) => name.startsWith(`${d} `)) ||
    villages.some((v) => ` ${name} `.includes(` ${v} `) || ` ${name} `.includes(` ${v}s `));
  return (names) => {
    const [own, ...alternates] = names;
    if (own === undefined || generic.size === 0 || !qualified(own)) return names;
    return [own, ...alternates.filter((n) => !generic.has(n))];
  };
}
