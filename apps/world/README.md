# apps/world

Prototype (#105): Nykarleby town centre as a retro top-down block world, from OpenStreetMap.
Research: `docs/3d-world.md`.

- `pnpm world` starts the viewer (Vite, http://localhost:5180).
- `pnpm --filter @tuttemuj/world fetch-osm` fetches OSM once (one Overpass request; run rarely).
- `pnpm --filter @tuttemuj/world build-grid` rasterises it to a 4 m grid with place markers.
- `pnpm --filter @tuttemuj/world build-tiles` draws our own 16×16 tile set from code
  (palette `src/tiles/palette.ts`, 31 colours; edge, winter and roof tiles) into `public/tiles/atlas.png`. Add a path and
  scale (`… build-tiles /tmp/atlas.png 8`) for an enlarged preview.

Tiles (#165): kerbs, path verges and shorelines are edge tiles the ground shader lays along
borders between cell kinds (`src/tiles/edges.ts`). L/T houses are split into rectangular
wings, each with its own ridge (`src/tiles/wings.ts`). Press V (or open `?winter`) for snow.

Heights: OSM has no levels in the centre, so storeys come from the building type (house 1,
default 2, apartments 3, church 6).

## Play mode (#172)

Press **P** or the "Spela" button (or open `/?play`, `/?play=<placeId>`). Walk a pixel character with WASD/arrows, or the touch joystick on phones; buildings and water block you. Walk over a cyan diamond to pick up that place: its card opens (our own line, the card photo loaded from nykarlebyvyer.nu, a link to the page). Collected places stay grey and are saved in localStorage. The cards come from `data/game/cards.json`, loaded only when play mode starts.

## Licence

`data/osm-centre.json` and `data/grid.json` are derived from OpenStreetMap:
**© OpenStreetMap contributors**, available under the
[Open Database License (ODbL)](https://www.openstreetmap.org/copyright).
Markers come from our own `data/entities/places.json` and link to nykarlebyvyer.nu.
