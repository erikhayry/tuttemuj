import type { ImageScene } from "./image-scene.ts";

/**
 * Each row's `sameAs` group (#390): the rows joined to it by `sameAs` links in either direction,
 * itself included. Links may form cycles (#370); `seen` visits each row once, so the walk ends.
 */
const sameAsGroups = (scenes: readonly ImageScene[]): Map<string, readonly string[]> => {
  const links = new Map<string, string[]>();
  const link = (from: string, to: string) => links.set(from, [...(links.get(from) ?? []), to]);
  for (const s of scenes)
    if (s.sameAs) {
      link(s.url, s.sameAs);
      link(s.sameAs, s.url);
    }
  const order = new Map(scenes.map((s, i) => [s.url as string, i]));
  const at = (url: string) => order.get(url) ?? Number.MAX_SAFE_INTEGER;
  const groups = new Map<string, readonly string[]>();
  for (const start of links.keys()) {
    if (groups.has(start)) continue;
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      for (const next of links.get(queue.shift() as string) ?? [])
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
    }
    const group = [...seen].sort((a, b) => at(a) - at(b));
    for (const url of group) groups.set(url, group);
  }
  return groups;
};

const nameKey = (name: string) => name.trim().toLowerCase();

/**
 * Places across `sameAs` copies (#390). Rows linked by `sameAs` are the same picture, but a larger
 * copy often shows landmarks its cropped or smaller twin's row leaves out. Each row keeps its own
 * places first, then gets the other places of its group (each name once, in file order), so builders
 * see the union, like `withSameAsCameras` does for cameras. The file stays as written. AI-generated
 * rows neither give nor get places: nothing in them is evidence (#273).
 */
export const withSameAsPlaces = (scenes: readonly ImageScene[]): ImageScene[] => {
  const groups = sameAsGroups(scenes);
  const byUrl = new Map(scenes.map((s) => [s.url as string, s]));
  return scenes.map((s) => {
    const group = groups.get(s.url);
    if (!group || s.aiGenerated) return s;
    const names = new Set(s.places.map((p) => nameKey(p.name)));
    const extra = group.flatMap((url) => {
      const other = byUrl.get(url);
      if (!other || other === s || other.aiGenerated) return [];
      return other.places.filter((p) => {
        if (names.has(nameKey(p.name))) return false;
        names.add(nameKey(p.name));
        return true;
      });
    });
    return extra.length > 0 ? { ...s, places: [...s.places, ...extra] } : s;
  });
};
