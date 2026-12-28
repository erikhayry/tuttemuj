import type { FrontierEntry, ImagePlaceExclusion, ImageScene, PlaceEntity } from "@tuttemuj/schema";
import {
  ImagePlaceSource,
  ImagePlaceVia,
  imagePlaceExcluded,
  normalizeName,
  SourceUrl,
} from "@tuttemuj/schema";
import { Schema } from "effect";
import type { ImageFactPlaceRow, ImageFactRow } from "./rows.ts";

/**
 * One image tied to one place (`image_places`, #392): from page image facts, from our scene
 * descriptions, or both. Keyed by the image URL, so a picture shown on several pages is one row.
 */
export const ImagePlaceRow = Schema.Struct({
  image_url: SourceUrl,
  place_id: Schema.String,
  source: ImagePlaceSource,
  /** How the scene knew. Null when only a page fact ties them. */
  via: Schema.NullOr(ImagePlaceVia),
});
export type ImagePlaceRow = typeof ImagePlaceRow.Type;

/** What `imagePlaceRows` reads. Scenes are optional so old callers and tests keep working. */
export type ImagePlaceInput = {
  places: readonly PlaceEntity[];
  frontier: readonly FrontierEntry[];
  imageFacts: readonly ImageFactRow[];
  imageFactPlaces: readonly ImageFactPlaceRow[];
  /** `currentScenes`: places shared across `sameAs` copies already merged in. */
  scenes?: readonly ImageScene[] | undefined;
  /** `latestScenes`: each row's own places, to tell a `sameAs` place from one the row names. */
  ownScenes?: readonly ImageScene[] | undefined;
  exclusions?: readonly ImagePlaceExclusion[] | undefined;
};

/**
 * A scene names gazetteer places. Name, alias or gazetteer name → place id. When a name fits several
 * places, a single located one wins (the button only uses located places); otherwise it is left out:
 * we never guess which one.
 */
export const sceneNameIndex = (places: readonly PlaceEntity[]) => {
  const byName = new Map<string, PlaceEntity[]>();
  for (const p of places)
    for (const name of new Set([p.name, ...p.aliases, ...p.gazetteerNames].map(normalizeName)))
      byName.set(name, [...(byName.get(name) ?? []), p]);
  return (name: string): string | undefined => {
    const all = byName.get(normalizeName(name)) ?? [];
    if (all.length === 1) return all[0]?.id;
    const located = all.filter((p) => p.location !== undefined);
    return located.length === 1 ? located[0]?.id : undefined;
  };
};

/** Image→place rows from page facts and scene places, one per (image, place). */
export function imagePlaceRows(input: ImagePlaceInput): ImagePlaceRow[] {
  // A fact's image is the n-th large image of its page in the frontier (`[bild n]`).
  const imagesOf = new Map(input.frontier.map((e) => [e.url, (e.images ?? []).map((i) => i.url)]));
  const factUrl = new Map(
    input.imageFacts.map((f) => [f.id, imagesOf.get(f.page_url)?.[f.image_number - 1]]),
  );
  const rows = new Map<
    string,
    { image_url: string; place_id: string; fact: boolean; via?: ImagePlaceVia }
  >();
  const at = (image_url: string, place_id: string) => {
    const key = `${image_url}\n${place_id}`;
    const row = rows.get(key) ?? { image_url, place_id, fact: false };
    rows.set(key, row);
    return row;
  };
  for (const link of input.imageFactPlaces) {
    const url = factUrl.get(link.image_id);
    if (url !== undefined) at(url, link.place_id).fact = true;
  }

  const placeId = sceneNameIndex(input.places);
  const exclusions = input.exclusions ?? [];
  const excludedName = imagePlaceExcluded(exclusions);
  // An exclusion names the place as the page writes it; the scene may use another of its names.
  const excludedIds = new Set(
    exclusions.flatMap((x) => {
      const id = placeId(x.place);
      return id === undefined ? [] : [`${x.imageUrl}\n${id}`];
    }),
  );
  const own = new Map(
    (input.ownScenes ?? []).map((s) => [
      s.url as string,
      new Set(s.places.map((p) => normalizeName(p.name))),
    ]),
  );
  for (const scene of input.scenes ?? []) {
    // AI-generated pictures show nothing that was there (#273), so they tie no image to a place.
    if (scene.aiGenerated) continue;
    const mine = own.get(scene.url);
    for (const p of scene.places) {
      const id = placeId(p.name);
      if (id === undefined || excludedName(scene.url, p.name)) continue;
      if (excludedIds.has(`${scene.url}\n${id}`)) continue;
      const via: ImagePlaceVia = mine && !mine.has(normalizeName(p.name)) ? "same_as" : p.via;
      const row = at(scene.url, id);
      // The scene's own word wins over a `sameAs` copy's; "page" over "landmark".
      if (row.via === undefined || rank(via) < rank(row.via)) row.via = via;
    }
  }

  return [...rows.values()]
    .map((r) =>
      Schema.decodeUnknownSync(ImagePlaceRow)({
        image_url: r.image_url,
        place_id: r.place_id,
        source: r.via === undefined ? "page_fact" : r.fact ? "both" : "scene",
        via: r.via ?? null,
      }),
    )
    .sort((a, b) => a.image_url.localeCompare(b.image_url) || a.place_id.localeCompare(b.place_id));
}

const rank = (via: ImagePlaceVia) => ["page", "landmark", "same_as"].indexOf(via);
