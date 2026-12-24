/**
 * Owner verdicts (data/sources/gem-reviews.json, #203) applied to candidates and gems. A verdict is
 * keyed by gem id, which is a hash of kind + place + source (+ image), so it survives rebuilds as
 * long as the gem itself does.
 */
import type { Gem, GemCandidate, GemReview } from "@tuttemuj/schema";
import { gemId } from "./select.ts";

/** Candidates the owner dropped are removed before selection, so the next-best can take the slot. */
export const withoutDropped = (
  candidates: readonly GemCandidate[],
  reviews: readonly GemReview[],
): GemCandidate[] => {
  const dropped = new Set(reviews.filter((r) => r.verdict === "drop").map((r) => r.id));
  return candidates.filter((c) => !dropped.has(gemId(c)));
};

/** Kept and edited gems are `reviewed`; an edit also replaces the why-line. */
export const applyReviews = (gems: readonly Gem[], reviews: readonly GemReview[]): Gem[] => {
  const byId = new Map(reviews.map((r) => [r.id, r]));
  return gems.map((g) => {
    const r = byId.get(g.id);
    if (!r || r.verdict === "drop") return g;
    return r.verdict === "edit" ? { ...g, why: r.why, reviewed: true } : { ...g, reviewed: true };
  });
};

/** Verdicts whose gem is not built any more (its page, place or image changed). */
export const staleReviews = (gems: readonly Gem[], reviews: readonly GemReview[]): string[] => {
  const ids = new Set(gems.map((g) => g.id));
  return reviews.filter((r) => r.verdict !== "drop" && !ids.has(r.id)).map((r) => r.id);
};
