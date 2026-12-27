import type { ImageScene } from "./image-scene.ts";

/**
 * Camera points across `sameAs` links (#319). Two rows linked by `sameAs` are the same picture
 * (a copy on another page, a colour and a b/w print of one view), so they were taken from the same
 * spot. A row without a camera gets its partner's: the one it names first, else one that names it.
 * The file stays as written (each row keeps its own words); builders call this when they read it.
 * AI-generated rows never get a camera (#273).
 */
export const withSameAsCameras = (scenes: readonly ImageScene[]): ImageScene[] => {
  const cameraOf = new Map(scenes.flatMap((s) => (s.camera ? [[s.url, s.camera] as const] : [])));
  // The reverse link: a row that names this one as `sameAs` and has a camera.
  const namedBy = new Map(
    scenes.flatMap((s) => (s.sameAs && s.camera ? [[s.sameAs, s.camera] as const] : [])),
  );
  return scenes.map((s) => {
    if (s.camera || s.aiGenerated) return s;
    const camera = (s.sameAs ? cameraOf.get(s.sameAs) : undefined) ?? namedBy.get(s.url);
    return camera ? { ...s, camera } : s;
  });
};
