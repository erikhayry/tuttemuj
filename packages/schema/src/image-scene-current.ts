import type { ImageScene } from "./image-scene.ts";
import { withSameAsCameras } from "./image-scene-camera.ts";
import { withSameAsPlaces } from "./image-scene-places.ts";

/**
 * The rows that count (#340). data/derived/image-scenes.jsonl is append-only, so a re-described
 * image (`data/sources/image-redescribe.json`) gets a second row: the later row for a URL wins, at
 * the place of the first one, so the file order stays stable.
 */
export const latestScenes = (scenes: readonly ImageScene[]): ImageScene[] => {
  const last = new Map(scenes.map((s) => [s.url, s]));
  // A Set keeps first-seen order: each URL once, where it first appeared.
  return [...new Set(scenes.map((s) => s.url))].flatMap((url) => {
    const s = last.get(url);
    return s ? [s] : [];
  });
};

/**
 * A mirrored scan keeps its camera point but loses the bearing (#340): the picture shows the view
 * flipped, so "stand here and look this way" would not match it. Also covers a bearing a mirrored row
 * got from a `sameAs` partner.
 */
const withoutMirroredBearing = (s: ImageScene): ImageScene => {
  if (!s.mirrored || s.camera?.bearing === undefined) return s;
  // Rest destructuring drops one key and keeps the others, like Zod's `.omit()` on a value.
  const { bearing: _bearing, ...camera } = s.camera;
  return { ...s, camera };
};

/**
 * What builders read: the latest row per image, `sameAs` cameras filled and places shared (#390),
 * mirrored bearings dropped.
 */
export const currentScenes = (scenes: readonly ImageScene[]): ImageScene[] =>
  withSameAsPlaces(withSameAsCameras(latestScenes(scenes))).map(withoutMirroredBearing);
