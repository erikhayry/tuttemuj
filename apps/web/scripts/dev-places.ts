// A Vite plugin for the dev map (src/dev/): serves the located places as `/__dev/places.json`
// during `vite dev` only (`apply: "serve"`), so nothing of it is in `vite build`. The app's own
// places.json has no points (it does not need them), and data/entities/places.json is too big to
// load in the browser, so this keeps only id, name and point.
import { readFileSync } from "node:fs";
import { DevPlaces, PlaceEntity } from "@tuttemuj/schema";
import { Schema } from "effect";
import type { Plugin } from "vite";

const source = new URL("../../../data/entities/places.json", import.meta.url);

const build = (): string => {
  const places = Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
    JSON.parse(readFileSync(source, "utf8")),
  ).flatMap(({ id, name, location }) => (location ? [{ id, name, ...location }] : []));
  return JSON.stringify(Schema.encodeSync(DevPlaces)(places));
};

export const devPlaces = (): Plugin => {
  let cached: string | undefined;
  return {
    name: "tuttemuj-dev-places",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__dev/places.json", (_req, res) => {
        cached ??= build();
        res.setHeader("content-type", "application/json");
        res.end(cached);
      });
    },
  };
};
