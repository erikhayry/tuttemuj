/**
 * Real camera points from /images-describe (#100, data/derived/image-scenes.jsonl): where the
 * photographer stood and which way they looked. They replace the fallback point of a photo spot,
 * and add a spot for a described image that had none (its page facts named no single place).
 */
import {
  type ImageClassification,
  type ImageScene,
  isShowableImage,
  normalizeName,
  type PhotoSpot,
} from "@tuttemuj/schema";
import { type PlaceLookup, stableId } from "./shared.ts";

export type CameraStats = { upgraded: number; added: number };

export function withCameraPoints(
  spots: readonly PhotoSpot[],
  scenes: readonly ImageScene[],
  lookup: PlaceLookup,
  classes: readonly ImageClassification[],
): { spots: PhotoSpot[]; stats: CameraStats } {
  // A scene names places by gazetteer name; a place lists the gazetteer entries it is built from.
  const byGazetteerName = new Map<string, string>();
  for (const place of lookup.located.values())
    for (const name of [place.name, ...place.gazetteerNames])
      if (!byGazetteerName.has(normalizeName(name)))
        byGazetteerName.set(normalizeName(name), place.id);
  const classOf = new Map(classes.map((c) => [c.url as string, c]));

  const byImage = new Map(spots.map((s) => [s.imageUrl as string, s]));
  const stats: CameraStats = { upgraded: 0, added: 0 };
  for (const scene of scenes) {
    const camera = scene.camera;
    if (!camera) continue;
    const at = { spot: camera.location, bearing: camera.bearing, precision: "camera" as const };
    const old = byImage.get(scene.url);
    if (old) {
      byImage.set(scene.url, { ...old, ...at });
      stats.upgraded++;
      continue;
    }
    // A new spot belongs to the first located place the page ties the image to, then any shown.
    const ordered = [
      ...scene.places.filter((p) => p.via === "page"),
      ...scene.places.filter((p) => p.via !== "page"),
    ];
    const placeId = ordered
      .map((p) => byGazetteerName.get(normalizeName(p.name)))
      .find((id) => id !== undefined);
    const c = classOf.get(scene.url);
    if (!placeId || !c || !isShowableImage(c)) continue;
    byImage.set(scene.url, {
      id: stableId("photo-spot", scene.url, placeId),
      imageUrl: scene.url,
      pageUrl: scene.pageUrl,
      placeId,
      ...at,
    });
    stats.added++;
  }
  const out = [...byImage.values()].sort(
    (a, b) => a.placeId.localeCompare(b.placeId) || a.id.localeCompare(b.id),
  );
  return { spots: out, stats };
}
