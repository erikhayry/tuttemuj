/**
 * Our own 31-colour palette for a Nordic small town (original, not taken from any game).
 * Every tile pixel is one of these; the tile script checks it. Hex as 0xRRGGBB.
 */
export const palette = {
  // Grass and forest, dark to light.
  grass0: 0x1f3320,
  grass1: 0x2e4a26,
  grass2: 0x3f6b30,
  grass3: 0x5a8a3c,
  grass4: 0x7aa64a,
  // Asphalt.
  asphalt0: 0x2f3036,
  asphalt1: 0x45464e,
  asphalt2: 0x5c5d66,
  // Gravel and sand.
  earth0: 0x7d6a4f,
  earth1: 0xa48c64,
  earth2: 0xc8b182,
  earth3: 0xe2d3a4,
  // Paving stone.
  stone0: 0x8a8a86,
  stone1: 0xaeaca4,
  // River water and a glint.
  water0: 0x1d3b5e,
  water1: 0x2a5684,
  water2: 0x3f78a8,
  water3: 0x8fc0dc,
  // Red ochre (falu red) walls and roof tiles.
  red0: 0x6e2219,
  red1: 0x9a3324,
  red2: 0xbf4a32,
  // Yellow ochre walls.
  ochre0: 0xa8782c,
  ochre1: 0xd6a640,
  ochre2: 0xeccb6e,
  // White trim and snow, with two cool shadow tones for winter.
  white: 0xf1ece0,
  snow0: 0xc5cfda,
  snow1: 0x93a7bc,
  // Black and grey roofs (tin, felt).
  black: 0x1b1b20,
  grey0: 0x6a7078,
  grey1: 0x8e959c,
  // Window glass.
  glass: 0x22344a,
} as const;

export type Colour = keyof typeof palette;
