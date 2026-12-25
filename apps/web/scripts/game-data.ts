// Builds the game files the web app loads: public/game/*.json from data/game and data/entities,
// with only the fields the app needs (no page text, no scores). Run before `vite dev` and
// `vite build`; the output is gitignored, since data/ is the source.
//
//   node --import tsx scripts/game-data.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Badge, PlaceEntity, WebBadges, WebPlaces } from "@tuttemuj/schema";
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

// Only located places can be visited. Each links to its main page (else its first page).
const places = Object.fromEntries(
  Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(read("entities/places.json"))
    .filter((p) => p.location !== undefined)
    .map((p) => [p.id, { name: p.name, mainPage: p.mainPage ?? (p.pages[0] as string) }]),
);

mkdirSync(out, { recursive: true });
write("badges.json", WebBadges, badges);
write("places.json", WebPlaces, places);
console.log(
  `game data: ${badges.length} badges, ${Object.keys(places).length} places → public/game/`,
);
