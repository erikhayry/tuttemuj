// Builds the game files the web app loads: public/game/*.json from data/game, data/entities and
// data/derived/image-scenes.jsonl, with only the fields the app needs (no page text, no scores). Run before `vite dev` and
// `vite build`; the output is gitignored, since data/ is the source.
//
//   node --import tsx scripts/game-data.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  Badge,
  currentScenes,
  Gem,
  ImageScene,
  PlaceEntity,
  WebBadges,
  WebCameraPoints,
  WebGems,
  WebPlaces,
} from "@tuttemuj/schema";
import { Schema } from "effect";

const root = new URL("../../../", import.meta.url);
const out = new URL("../public/game/", import.meta.url);

const read = (file: string): unknown =>
  JSON.parse(readFileSync(new URL(`data/${file}`, root), "utf8"));

// Decoding the source and encoding the output with Schemas checks both ends of the copy.
const write = <S extends Schema.Codec<unknown, unknown>>(
  file: string,
  schema: S,
  value: S["Type"],
) => writeFileSync(new URL(file, out), JSON.stringify(Schema.encodeSync(schema)(value)));

const badges = Schema.decodeUnknownSync(Schema.Array(Badge))(read("game/badges.json")).map(
  ({ id, rule, sourceUrls }) => ({ id, rule, ...(sourceUrls ? { sourceUrls } : {}) }),
);

/**
 * The plan ships only gems the owner reviewed (`reviewed: true`), but none are reviewed yet
 * (2026-12-25). v1 is not live, so every gem ships for now; set this to `false` once the top 50 are
 * reviewed (owner decision in #111).
 */
const SHIP_UNREVIEWED_GEMS = true;

const gems = Schema.decodeUnknownSync(Schema.Array(Gem))(read("game/gems.json"))
  .filter((g) => SHIP_UNREVIEWED_GEMS || g.reviewed)
  .map(({ id, kind, placeId, point, sourceUrl, imageUrl, why, rarity }) => ({
    id,
    kind,
    placeId,
    point,
    sourceUrl,
    ...(imageUrl ? { imageUrl } : {}),
    why,
    rarity,
  }));

// Only located places can be visited. Each links to its main page (else its first page).
const places = Object.fromEntries(
  Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(read("entities/places.json"))
    .filter((p) => p.location !== undefined)
    .map((p) => [p.id, { name: p.name, mainPage: p.mainPage ?? (p.pages[0] as string) }]),
);

// Camera points for the `photographer` badge: only the point, the bearing and the two URLs. The
// subject and evidence (our own words, but text) stay out. One point per image.
const cameras = [
  ...new Map(
    // Latest row per image, `sameAs` cameras shared (#319), no bearing from a mirrored scan (#340).
    currentScenes(
      readFileSync(new URL("data/derived/image-scenes.jsonl", root), "utf8")
        .split("\n")
        .filter((line) => line.trim() !== "")
        .map((line) => Schema.decodeUnknownSync(ImageScene)(JSON.parse(line))),
    )
      .flatMap(({ url, pageUrl, camera }) =>
        camera
          ? [
              {
                point: camera.location,
                ...(camera.bearing !== undefined ? { bearing: camera.bearing } : {}),
                imageUrl: url,
                pageUrl,
              },
            ]
          : [],
      )
      .map((c) => [c.imageUrl, c] as const),
  ).values(),
];

mkdirSync(out, { recursive: true });
write("badges.json", WebBadges, badges);
write("places.json", WebPlaces, places);
write("gems.json", WebGems, gems);
write("cameras.json", WebCameraPoints, cameras);
console.log(
  `game data: ${badges.length} badges, ${gems.length} gems, ${Object.keys(places).length} places, ${cameras.length} camera points → public/game/`,
);
