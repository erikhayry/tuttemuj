import { blank, each, get, rng, set, shade, type Tile, tileNoise } from "./draw.ts";

/** Ground tiles. One tile covers 16 m in the world, so one pixel is about a metre. */

export const grass = (): Tile => {
  const t = blank("grass2");
  const n = tileNoise(11);
  const r = rng(12);
  each((x, y) =>
    set(t, x, y, shade(["grass1", "grass2", "grass2", "grass3"], n(x, y) * 0.7 + r() * 0.3)),
  );
  // A few light blades and dark tufts.
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(r() * 16);
    const y = Math.floor(r() * 16);
    set(t, x, y, "grass4");
    set(t, x, y + 1, "grass3");
  }
  for (let i = 0; i < 6; i++) set(t, Math.floor(r() * 16), Math.floor(r() * 16), "grass1");
  return t;
};

export const forest = (): Tile => {
  const t = blank("grass0");
  const r = rng(21);
  // Tree crowns: round blobs, lit from the north-west, shadow to the south-east.
  const crowns = [
    [3, 3, 3],
    [11, 5, 3.5],
    [6, 11, 3],
    [14, 13, 2.5],
  ] as const;
  for (const [cx, cy, rad] of crowns)
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > rad) continue;
        const lit = -dx - dy + r() * 2;
        set(t, cx + dx, cy + dy, lit > 2.5 ? "grass3" : lit > -1.5 ? "grass2" : "grass1");
      }
  for (let i = 0; i < 6; i++) set(t, Math.floor(r() * 16), Math.floor(r() * 16), "grass4");
  return t;
};

const speckle = (
  base: Tile,
  seed: number,
  colours: Parameters<typeof shade>[0],
  amount: number,
) => {
  const r = rng(seed);
  each((x, y) => {
    if (r() < amount) set(base, x, y, colours[Math.floor(r() * colours.length)] ?? "black");
  });
  return base;
};

export const asphalt = (): Tile => {
  const t = speckle(blank("asphalt1"), 31, ["asphalt0", "asphalt2"], 0.28);
  // A thin crack.
  for (const [x, y] of [
    [3, 9],
    [4, 9],
    [5, 10],
    [6, 10],
    [7, 11],
  ] as const)
    set(t, x, y, "asphalt0");
  return t;
};

export const gravel = (): Tile =>
  speckle(blank("earth1"), 41, ["earth0", "earth2", "earth2", "stone0"], 0.45);

export const sand = (): Tile => {
  const t = speckle(blank("earth2"), 51, ["earth3", "earth3", "earth1"], 0.25);
  // Soft wind ripples.
  each((x, y) => {
    if ((x + y * 3) % 11 === 0) set(t, x, y, "earth1");
  });
  return t;
};

/** Paving stones, 4 × 4 px (about a metre) in a running bond, light mortar. */
export const pavement = (): Tile => {
  const t = blank("stone1");
  const r = rng(61);
  each((x, y) => {
    const offset = Math.floor(y / 4) % 2 === 0 ? 0 : 2;
    if (y % 4 === 3 || (x + offset) % 4 === 3) set(t, x, y, "stone0");
    else if (r() < 0.08) set(t, x, y, "earth2");
  });
  return t;
};

/** Water: dark bands from noise, short wave crests that move between the two frames. */
export const water = (frame: 0 | 1): Tile => {
  const t = blank("water1");
  const n = tileNoise(71);
  each((x, y) => {
    if (n(x, y) < 0.35) set(t, x, y, "water0");
  });
  const r = rng(72);
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(r() * 16) + frame * 3;
    const y = Math.floor(r() * 16) + frame;
    set(t, x, y, "water2");
    set(t, x + 1, y, "water2");
    set(t, x + 2, y, get(t, x + 2, y) === "water0" ? "water2" : "water3");
  }
  return t;
};
