// A bridge: a plank deck on the footprint, railings along its long sides, and piers between spans.
// The footprint is the deck's outline (OSM draws bridges as lines, so the spec holds a rectangle
// built around the line). The model's z = 0 is the water or ground under the bridge.
import type { BridgeDeck, Palette } from "@tuttemuj/schema";
import type { Grid } from "./grid.ts";
import type { Mask } from "./mask.ts";

/** Plank colour stripes: every other board across the deck is a shade darker. */
const PLANK_STEP = 2;

export const paintBridge = (g: Grid, deckMask: Mask, b: BridgeDeck, vs: number, p: Palette) => {
  const top = Math.round(b.deck / vs);
  const thick = Math.max(1, Math.round(0.6 / vs));
  const rail = Math.round(b.railing / vs);
  // The deck runs along x (the frame turns the longest side to x), so spans split the x extent.
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  for (let y = 0; y < deckMask.h; y++)
    for (let x = 0; x < deckMask.w; x++)
      if (deckMask.has(x, y)) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      }
  const spanLength = (maxX - minX + 1) / b.spans;
  const pierWidth = Math.max(2, Math.round(1.5 / vs));
  const isPier = (x: number): boolean => {
    for (let i = 1; i < b.spans; i++) {
      const at = Math.round(minX + i * spanLength);
      if (x >= at - pierWidth / 2 && x < at + pierWidth / 2) return true;
    }
    return false;
  };
  for (let y = 0; y < deckMask.h; y++)
    for (let x = 0; x < deckMask.w; x++) {
      if (!deckMask.has(x, y)) continue;
      const edge = deckMask.edge(x, y);
      // Deck: `roof` is the plank colour, `trim` the darker boards and the railings.
      for (let z = top - thick; z < top; z++)
        g.set(x, y, z, x % (PLANK_STEP * 2) < PLANK_STEP ? p.roof : p.trim);
      // Railing: posts every ~2 m with a top rail between them, on the long sides only.
      if (edge.y && !edge.x) {
        const post = x % Math.round(2 / vs) === 0;
        for (let z = top; z < top + rail; z++)
          if (post || z === top + rail - 1) g.set(x, y, z, p.trim);
      }
      // Piers: stone (`wall`) blocks under the deck, narrower than it so they read as piers.
      if (isPier(x) && !edge.y) for (let z = 0; z < top - thick; z++) g.set(x, y, z, p.wall);
    }
};
