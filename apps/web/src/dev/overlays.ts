import { DevPlaces, WebCameraPoints, WebGems } from "@tuttemuj/schema";
import { Effect, Schema } from "effect";
import L from "leaflet";
import type { OverlayName } from "./model.ts";

// The points the dev map can draw: located places (from the dev server, scripts/dev-places.ts),
// gems and camera points (the app's own game files). Each file is decoded with its Schema; one that
// fails to load leaves its layer empty and logs why.

const dot = (lat: number, lng: number, className: string, label: string) =>
  L.circleMarker([lat, lng], { radius: 5, className }).bindTooltip(label);

/** Fetch one file, decode it and add a dot per item to `group`. Never fails: errors only log. */
const draw = <S extends Schema.Top>(
  url: string,
  schema: S,
  group: L.LayerGroup,
  toDots: (value: S["Type"]) => ReadonlyArray<L.Layer>,
) =>
  Effect.tryPromise(() => fetch(url).then((r) => r.json())).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(schema)),
    Effect.flatMap((value) =>
      Effect.sync(() => {
        for (const layer of toDots(value)) group.addLayer(layer);
      }),
    ),
    // `catchCause` handles any failure (network, bad JSON, Schema mismatch) in one place.
    Effect.catchCause((cause) => Effect.logWarning(`dev map: could not load ${url}`, cause)),
  );

/** Fill the layer groups, all three files at once. */
export const loadOverlays = (groups: Record<OverlayName, L.LayerGroup>) =>
  Effect.all(
    [
      draw("/__dev/places.json", DevPlaces, groups.places, (places) =>
        places.map((p) => dot(p.lat, p.lng, "dev-place", p.name)),
      ),
      draw("/game/gems.json", WebGems, groups.gems, (gems) =>
        gems.map((g) =>
          dot(g.point.lat, g.point.lng, "dev-gem", `${g.id} (${g.kind}, ${g.rarity})`),
        ),
      ),
      draw("/game/cameras.json", WebCameraPoints, groups.cameras, (cameras) =>
        cameras.map((c) => dot(c.point.lat, c.point.lng, "dev-camera", c.pageUrl)),
      ),
    ],
    { concurrency: "unbounded" },
  );
