// Pick how key landmarks look from our own saved descriptions (#340). Pure, so the build is
// deterministic: the same rows always give the same file.
import type { ImageScene, LandmarkLooks } from "@tuttemuj/schema";
import { withDistinguishingLook } from "./landmark-distinct.ts";
import { isDistinctiveLook, withoutFramePosition } from "./landmark-look-words.ts";

/** At most this many landmarks, and only ones recognised in at least `MIN_SIGHTINGS` pictures. */
export const MAX_LANDMARKS = 12;
const MIN_SIGHTINGS = 3;
const LOOKS_PER_LANDMARK = 4;
/** A clause shorter than this says too little about how the thing looks ("Bron syns."). */
const MIN_LOOK_LENGTH = 25;

/**
 * Words about shape, colour and material: a clause with more of them says more about the look than
 * one that only says where the thing is ("syns till höger").
 */
const LOOK_WORDS =
  /\b(röd\w*|vit\w*|gul\w*|grå\w*|svart\w*|torn\w*|hörntorn\w*|spir\w*|lanternin\w*|kupol\w*|cistern\w*|rund\w*|valv\w*|gavel\w*|tak\w*|sten\w*|trä\w*|räcke\w*|fönster\w*|fasad\w*|skylt\w*|fors\w*|damm\w*|långa|stor\w*|liten|lilla|mindre|fristående)\b/giu;
const lookScore = (look: string) => look.match(LOOK_WORDS)?.length ?? 0;

/**
 * Words that point at a source rather than at what is seen (#357): the page, its facts or caption,
 * the file name, OSM, the gazetteer, the nearby list, or an earlier look ("som kyrkans look").
 * `printed text:` and `landmark looks:` tags (#374) are sources too: a name read off the picture or a
 * match against these looks says nothing new about how the thing looks. Another image's file name
 * ("samma hus som på n195x.jpg", #378) points at that row, not at this picture.
 */
const SOURCE_WORDS =
  /\b(nearby|sidan\w*|sidans|page|nämn\w*|enligt|fakta|bildtext\w*|caption|filnamn\w*|osm|printed|gazetteer\w*|look\w*|kopi\w*)\b|\.(jpe?g|png|gif)\b/iu;

/**
 * Only the visual part of an evidence string: its first clause (before "; sidan nämner …"), with
 * every comma part that names a source dropped ("Gul kyrka med högt torn, i nearby" → "Gul kyrka
 * med högt torn"). Empty when the first part itself is about a source.
 */
export const visualLook = (evidence: string) => {
  const parts = (evidence.split(";")[0] ?? "").trim().replace(/\.$/, "").split(/,\s*/);
  const kept = [];
  for (const part of parts) {
    if (SOURCE_WORDS.test(part)) break;
    kept.push(part);
  }
  return withoutFramePosition(kept.join(", ").trim());
};

export function landmarkLooks(
  scenes: readonly ImageScene[],
  /** Rows waiting to be described again: their words are suspect, so they are left out. */
  skip: ReadonlySet<string>,
  /**
   * Whether a name is a building or structure (#378). Rivers, areas and streets are left out: their
   * looks ("vatten i förgrunden") cannot tell one picture's place from another.
   */
  isStructure: (name: string) => boolean,
): LandmarkLooks {
  const byName = new Map<string, { look: string; imageUrl: string }[]>();
  for (const s of scenes) {
    if (skip.has(s.url) || s.aiGenerated) continue;
    for (const p of s.places.filter((p) => p.via === "landmark" && isStructure(p.name)))
      byName.set(p.name, [
        ...(byName.get(p.name) ?? []),
        { look: visualLook(p.evidence), imageUrl: s.url },
      ]);
  }
  return (
    [...byName]
      .filter(([, seen]) => seen.length >= MIN_SIGHTINGS)
      .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))
      .slice(0, MAX_LANDMARKS)
      .map(([name, seen]) => {
        // Most look words first, then the longest; one per wording (copies repeat their row's words).
        const unique = new Map<string, { look: string; imageUrl: string }>();
        // Only looks with a feature that tells landmarks apart (#378), not "stort hus med rött tak".
        for (const l of seen.filter(
          (l) => l.look.length >= MIN_LOOK_LENGTH && isDistinctiveLook(l.look),
        ))
          if (!unique.has(l.look.toLowerCase())) unique.set(l.look.toLowerCase(), l);
        const ranked = [...unique.values()].sort(
          (a, b) =>
            lookScore(b.look) - lookScore(a.look) ||
            b.look.length - a.look.length ||
            a.imageUrl.localeCompare(b.imageUrl),
        );
        // Kyrkan and klockstapeln look alike (#410): keep a look that tells them apart.
        const looks = withDistinguishingLook(
          name,
          ranked.slice(0, LOOKS_PER_LANDMARK),
          ranked,
          LOOKS_PER_LANDMARK,
        );
        return { name, sightings: seen.length, looks };
      })
      // A landmark with no distinctive look left gives the describer nothing to check against.
      .filter((l) => l.looks.length > 0)
  );
}
