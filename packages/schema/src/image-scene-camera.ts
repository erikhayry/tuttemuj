import type { ImageScene } from "./image-scene.ts";

/**
 * Camera points across `sameAs` links (#319). Two rows linked by `sameAs` are the same picture
 * (a copy on another page, a colour and a b/w print of one view), so they were taken from the same
 * spot. A row without a camera gets the nearest linked row's: the one it names first, else one that
 * names it, then further along the links (#370). Links may form cycles (027bergfeldt.jpg and
 * 027bergfeldtc.png name each other): the walk visits each row once, so it always ends, and each row
 * stays one row (a cycle never adds one). The file stays as written (each row keeps its own words);
 * builders call this when they read it. AI-generated rows never get a camera (#273).
 */
export const withSameAsCameras = (scenes: readonly ImageScene[]): ImageScene[] => {
  const byUrl = new Map(scenes.map((s) => [s.url as string, s]));
  // Both directions of every link: what a row names, then the rows that name it.
  const links = new Map<string, string[]>();
  const link = (from: string, to: string) => links.set(from, [...(links.get(from) ?? []), to]);
  for (const s of scenes) if (s.sameAs) link(s.url, s.sameAs);
  for (const s of scenes) if (s.sameAs) link(s.sameAs, s.url);

  // Breadth-first over the links, nearest first; `seen` is the cycle guard.
  const cameraFor = (url: string) => {
    const seen = new Set([url]);
    const queue = [...(links.get(url) ?? [])];
    while (queue.length > 0) {
      const next = queue.shift() as string;
      if (seen.has(next)) continue;
      seen.add(next);
      const camera = byUrl.get(next)?.camera;
      if (camera) return camera;
      queue.push(...(links.get(next) ?? []));
    }
    return undefined;
  };
  return scenes.map((s) => {
    if (s.camera || s.aiGenerated) return s;
    const camera = cameraFor(s.url);
    return camera ? { ...s, camera } : s;
  });
};

/** `sameAs` links that lead back to where they started (#370): fine for builders, listed by the audit. */
export const sameAsCycles = (scenes: readonly ImageScene[]): string[][] => {
  const named = new Map(scenes.flatMap((s) => (s.sameAs ? [[s.url as string, s.sameAs]] : [])));
  const cycles: string[][] = [];
  const done = new Set<string>();
  for (const start of named.keys()) {
    const path: string[] = [];
    let at: string | undefined = start;
    while (at !== undefined && !done.has(at) && !path.includes(at)) {
      path.push(at);
      at = named.get(at);
    }
    if (at !== undefined && path.includes(at)) cycles.push(path.slice(path.indexOf(at)));
    for (const p of path) done.add(p);
  }
  return cycles;
};
