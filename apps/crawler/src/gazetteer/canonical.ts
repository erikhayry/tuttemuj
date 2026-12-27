import { type GazetteerEntry, normalizeName } from "@tuttemuj/schema";

/**
 * Resolves a place name to its gazetteer name (#282): a gazetteer name stays as it is, and an
 * alternate name ("hällgrund", "nykarleby museum") becomes the name of the one entry that lists it.
 * An alternate name that two entries share is ambiguous and gives undefined, like an unknown name.
 */
export function canonicalName(
  entries: readonly GazetteerEntry[],
): (name: string) => string | undefined {
  const names = new Set(entries.map((e) => e.name));
  const byAlias = new Map<string, string | null>();
  for (const e of entries) {
    for (const alt of new Set((e.alternateNames ?? []).map(normalizeName))) {
      if (names.has(alt)) continue;
      // null marks an alias two entries share.
      byAlias.set(alt, byAlias.has(alt) && byAlias.get(alt) !== e.name ? null : e.name);
    }
  }
  return (name) => {
    const n = normalizeName(name);
    return names.has(n) ? n : (byAlias.get(n) ?? undefined);
  };
}
