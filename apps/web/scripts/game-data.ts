// Builds the game files the web app loads: public/game/*.json from data/game/*.json, with only the
// fields the app needs (no page text, no scores). Run before `vite dev` and `vite build`; the
// output is gitignored, since data/game is the source.
//
//   node --import tsx scripts/game-data.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Badge, WebBadges } from "@tuttemuj/schema";
import { Schema } from "effect";

const root = new URL("../../../", import.meta.url);
const out = new URL("../public/game/", import.meta.url);

const read = (file: string): unknown =>
  JSON.parse(readFileSync(new URL(`data/game/${file}`, root), "utf8"));

// Decoding the source and encoding the output with Schemas checks both ends of the copy.
const badges = Schema.decodeUnknownSync(Schema.Array(Badge))(read("badges.json")).map(
  ({ id, rule, sourceUrls }) => ({ id, rule, ...(sourceUrls ? { sourceUrls } : {}) }),
);

mkdirSync(out, { recursive: true });
writeFileSync(new URL("badges.json", out), JSON.stringify(Schema.encodeSync(WebBadges)(badges)));
console.log(`game data: ${badges.length} badges → public/game/`);
