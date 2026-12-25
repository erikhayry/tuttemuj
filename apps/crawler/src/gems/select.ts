/**
 * Turn scored candidates into gems (docs/gamification.md): drop scores below 6, keep the best per
 * kind per place and at most 2 per place. Every tie is broken by a fixed order, so the output is
 * the same on every run.
 */
import { createHash } from "node:crypto";
import { Gem, type GemCandidate, type GemRarity } from "@tuttemuj/schema";
import { Schema } from "effect";

export const MIN_SCORE = 6;
export const MAX_PER_PLACE = 2;

const KIND_ORDER = { story: 0, photo: 1, fact: 2 } as const;

/** Best first: score, then kind, then URLs. */
export const byRank = (a: GemCandidate, b: GemCandidate): number =>
  b.score - a.score ||
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
  a.sourceUrl.localeCompare(b.sourceUrl) ||
  (a.imageUrl ?? "").localeCompare(b.imageUrl ?? "") ||
  a.placeId.localeCompare(b.placeId);

const rarityOf = (score: number): GemRarity =>
  score >= 10 ? "legendarisk" : score >= 8 ? "sällsynt" : "vanlig";

export const gemId = (c: Pick<GemCandidate, "kind" | "placeId" | "sourceUrl" | "imageUrl">) =>
  `${c.kind}-${createHash("sha256")
    .update([c.kind, c.placeId, c.sourceUrl, c.imageUrl ?? ""].join("\n"))
    .digest("hex")
    .slice(0, 12)}`;

/** The chosen candidates, best first (for the report). */
export function selectCandidates(candidates: readonly GemCandidate[]): GemCandidate[] {
  const kept: GemCandidate[] = [];
  const seen = new Set<string>(); // placeId + kind, and kind + source: one gem per story or photo
  const perPlace = new Map<string, number>();
  for (const c of candidates.filter((c) => c.score >= MIN_SCORE).sort(byRank)) {
    const key = `${c.placeId}\n${c.kind}`;
    const source = `${c.kind}\n${c.sourceUrl}\n${c.imageUrl ?? ""}`;
    const n = perPlace.get(c.placeId) ?? 0;
    if (seen.has(key) || seen.has(source) || n >= MAX_PER_PLACE) continue;
    seen.add(key).add(source);
    perPlace.set(c.placeId, n + 1);
    kept.push(c);
  }
  return kept;
}

/** Gems for data/game/gems.json, sorted by id. Decoding checks each one against the schema. */
export const toGems = (chosen: readonly GemCandidate[]): Gem[] =>
  chosen
    .map(({ parts: _parts, ...c }) =>
      Schema.decodeUnknownSync(Gem)({
        id: gemId(c),
        ...c,
        rarity: rarityOf(c.score),
        reviewed: false,
      }),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
