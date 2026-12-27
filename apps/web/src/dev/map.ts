import "leaflet/dist/leaflet.css";
import { Effect, Queue, Stream } from "effect";
import { Mount } from "effect/ui";
import L from "leaflet";
import { Spot } from "../api/services/Api.ts";
import { GEM_HINT_RADIUS_M } from "../game/gems.ts";
import { VISIT_RADIUS_M } from "../game/geo.ts";
import { type OverlayName, Overlays } from "./model.ts";
import { loadOverlays } from "./overlays.ts";

// The Leaflet map, attached with a mount: Leaflet owns its element, the component only hands it
// over and hears back where the developer clicked or dropped the marker.

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const latLng = ({ lat, lng }: Spot): L.LatLngTuple => [lat, lng];
const spot = ({ lat, lng }: L.LatLng): Spot => ({ lat, lng });

// `Mount.makeStream` runs its body once when the element appears and reports a Stream of results
// (here: positions). `changes` brings the args again after each render that changed them, so the
// map follows the Model (arrow-key walks, overlay toggles) without being rebuilt.
export const AttachMap = Mount.makeStream(
  "dev/AttachMap",
  { args: { position: Spot, overlays: Overlays } },
  (node: HTMLElement, args, changes) =>
    // `Stream.callback` is a Stream fed by callbacks: each `Queue.offerUnsafe` is one element.
    Stream.callback<Spot>(
      Effect.fnUntraced(function* (queue) {
        // The body runs in the mount's Scope, which closes when the element is removed, so
        // `acquireRelease` removes the map (and its listeners) when the panel closes.
        const map = yield* Effect.acquireRelease(
          Effect.sync(() =>
            // `keyboard: false`: the arrow keys walk (view.ts) instead of panning the map.
            L.map(node, { keyboard: false }).setView(latLng(args.position), 17),
          ),
          (map) => Effect.sync(() => map.remove()),
        );
        L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);

        const marker = L.marker(latLng(args.position), {
          draggable: true,
          keyboard: false,
          icon: L.divIcon({ className: "dev-marker", iconSize: [18, 18] }),
        });
        const visit = L.circle(latLng(args.position), {
          radius: VISIT_RADIUS_M,
          className: "dev-radius-visit",
          interactive: false,
        });
        const hint = L.circle(latLng(args.position), {
          radius: GEM_HINT_RADIUS_M,
          className: "dev-radius-hint",
          interactive: false,
        });
        const radii = L.layerGroup([hint, visit]);
        const groups: Record<OverlayName, L.LayerGroup> = {
          places: L.layerGroup(),
          gems: L.layerGroup(),
          cameras: L.layerGroup(),
          radii,
        };
        marker.addTo(map);

        map.on("click", (e) => Queue.offerUnsafe(queue, spot(e.latlng)));
        marker.on("dragend", () => Queue.offerUnsafe(queue, spot(marker.getLatLng())));

        let current = args;
        const apply = ({ position, overlays }: typeof args) => {
          current = { position, overlays };
          for (const layer of [marker, visit, hint]) layer.setLatLng(latLng(position));
          for (const name of Object.keys(groups) as Array<OverlayName>) {
            if (overlays[name]) groups[name].addTo(map);
            else groups[name].remove();
          }
          // Keep the walker in view without jumping on every step.
          if (!map.getBounds().pad(-0.15).contains(latLng(position))) map.panTo(latLng(position));
        };
        apply(args);
        yield* Stream.runForEach(changes, (next) => Effect.sync(() => apply(next))).pipe(
          Effect.forkScoped,
        );

        // The points arrive after the map is up; then draw them per the latest toggles.
        yield* loadOverlays(groups).pipe(
          Effect.tap(() => Effect.sync(() => apply(current))),
          Effect.forkScoped,
        );
      }),
    ),
);
