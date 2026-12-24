# 3D world: a retro top-down Nykarleby

Research for #102 (epic #97). How to build Nykarleby as a top-down block world in the
spirit of late-90s top-down city games, which data to use, and which engine.
Checked 2026-12-24.

## 1. Look

What makes the style (the first Grand Theft Auto, 1997, is the reference: a top-down
camera over a city built from blocks placed on a grid, see
[Wikipedia](https://en.wikipedia.org/wiki/Grand_Theft_Auto_(video_game))):

- **Camera straight down** (or a few degrees off), slight perspective so walls lean
  outwards near the screen edges. Zoom out when moving fast, in when still.
- **Square grid.** Every ground cell is one tile: road, pavement, grass, water.
- **Buildings are extruded blocks.** A block has a lid (the roof texture, what you
  mostly see) and four side faces. Height = whole storeys.
- **Pixel textures.** Small tiles (16×16 or 32×32), a limited palette, no smoothing.

Original art only: our own palette and tiles, no assets, names, fonts or logos from any
game. We describe the style, we don't copy it.

Pixel feel in a modern renderer: render to a small target (e.g. 1/3 of screen size),
textures with nearest-neighbour filtering, then scale up with `image-rendering: pixelated`.

## 2. Data sources

| Source                                        | Licence                                                                                               | What it gives us                                                        |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| OpenStreetMap                                 | ODbL, attribute "© OpenStreetMap contributors" ([copyright](https://www.openstreetmap.org/copyright)) | Footprints, roads, river, landuse                                       |
| MML Topographic Database (MTK)                | CC BY 4.0 ([licence](https://www.maanmittauslaitos.fi/en/opendata-licence-cc40))                      | Building footprints with a class that encodes use and storeys           |
| MML Buildings 3D (LoD2)                       | CC BY 4.0 ([product](https://www.maanmittauslaitos.fi/en/node/14734))                                 | Real roof shapes and heights, but only a few sample areas so far        |
| MML elevation model 2 m, laser scanning 0.5 p | CC BY 4.0 ([laser data](https://www.maanmittauslaitos.fi/en/node/13295))                              | Terrain; heights from point cloud (5 p is paid and not redistributable) |
| Historic maps                                 | varies                                                                                                | Buildings that are gone                                                 |
| Our data                                      | ours                                                                                                  | Located places, uses with years, page links                             |

**OSM, measured** (one Overpass query, bbox 63.515–63.530 N, 22.515–22.545 E):
1301 buildings; 0 have `building:levels`, `height`, `roof:shape` or `start_date`;
1206 are just `building=yes`; 5 have a name. So OSM gives good footprints, roads and
water, but **no heights and almost no types**. A second query (roads, water, landuse)
timed out (502) twice; the prototype should retry with a long pause.

**MML MTK.** The open OGC API Features service
(`https://avoin-paikkatieto.maanmittauslaitos.fi/maastotiedot/features/v1/`, collection
`rakennus`, free API key) returns GeoJSON
([technical description](https://maanmittauslaitos.fi/en/node/13248)). The building
class encodes storeys, e.g. 42211 "residential, 1–2 storeys"; the INSPIRE buildings
theme says buildings are classed by purpose and number of floors
([avoindata](https://www.avoindata.fi/data/en/dataset/nls-fi-inspire-buildings-theme-dataset)).
Whether a separate floor-count field exists is unconfirmed: check in the pilot. Without
an API key, the whole MTK is mirrored as files at kartat.kapsi.fi / nic.funet.fi
([OSM wiki](https://wiki.openstreetmap.org/wiki/Fi:Maastotietokanta)). Note: OSM
considers CC BY 4.0 incompatible with ODbL, so MML data must never be put into OSM
itself; mixing them in our own app is fine with both attributions.

**MML Buildings 3D** (LoD2, from laser scanning) does **not** cover the Nykarleby centre
(checked 2026-12-24, #120). The kapsi mirror (`kartat.kapsi.fi/files/3D-rakennukset/kaikki/<year>/etrs89/citygml/`)
has a 2021 "Kokkola" block whose southernmost sheets reach Q3331D/F/H; Q3331H spans
N 7 056 000–7 062 000, about 3 km north of the bbox. The centre sheets (Q3331E, Q3331G)
are missing. Check again when MML finishes national laser scanning (planned end of 2026).

**Elevation.** The town is flat; the river banks are the only relief that matters.
Elevation 2 m is open (CC BY 4.0). Low priority.

**Historic maps.**

- nykarlebyvyer.nu has 193 map pages (`data/pages/sidor/karta/*`, from 1539 to 1975).
  We link to them only. Tracing building outlines from them would be derived data, but
  it is close to copying the map: **ask the site owner first**.
- MML old maps: start at [vanhatkartat.fi](https://www.vanhatkartat.fi); 1:20 000 basic
  maps from the 1940s on. Licence per sheet must be checked
  ([MML old printed maps](https://www.maanmittauslaitos.fi/en/node/164)).
- Senate Atlas (1870–1907): scans are held by the National Archives; Arcanum sells
  full-resolution scans ([Arcanum](https://maps.arcanum.com/en/map/finland1870/)).
  Licence unclear, so not a source for now.

**Our data.** 183 places have coordinates (`data/sources/manual-places.json`), 149 of
them in the town centre: lat 63.510–63.533, lng 22.515–22.551 (90 % within
63.518–63.528, 22.521–22.537). `PlaceUse` already has year spans (`from`/`to`), e.g.
"bageri 1890–1920". There is **no built/demolished year** and **no link from a place
to a building footprint** yet. Image scenes/landmarks (#100) can later put photos on
the map.

## 2b. Building heights from MTK (#120)

`data/world/building-heights.json` (schema `BuildingHeightsFile` in `packages/schema`)
gives storeys for every OSM building in the centre bbox. Attribution: **building storeys
© Maanmittauslaitos, Topographic Database, CC BY 4.0**; footprints © OpenStreetMap
contributors, ODbL. Keep both visible wherever the world is shown.

**Source file.** No API key: the kapsi mirror has the MTK per map sheet as GML,
`https://kartat.kapsi.fi/files/maastotietokanta/kaikki/etrs89/gml/Q3/Q33/Q3331R_mtk.zip`
(3.8 MB zip, 30 MB XML, EPSG:3067). Q3331R (E 272–284 km, N 7 050–7 062 km) alone
covers the bbox (E 276.8–279.0 km, N 7 050.3–7 052.8 km). The whole-country GeoPackage
(`geopackage_maasto/mtkmaasto.zip`) is 22 GB: never needed. To rebuild:

1. `mkdir -p .cache/mml/Q3331R`, download the zip into `.cache/mml/`, unzip into the folder.
2. `pnpm --filter @tuttemuj/world heights` (one Overpass request, cached in
   `.cache/world/osm-buildings.json`).

No GDAL: the GML is read with a regex (`apps/world/scripts/heights/mml.ts`), projected with
`proj4` and clipped with `polygon-clipping` (both pure JS).

**MTK fields.** Each `Rakennus` has `kerrosluku` (0 undefined, 1 = 1–2 storeys,
2 = 3 or more) and `kayttotarkoitus` (1 residential, 2 commercial/public, 3 holiday,
4 industrial, 5 church-related, 6 other, 8 church). So the class is only "1–2" or "3+":
there is no exact floor count.

**Match.** OSM footprints are projected to EPSG:3067 and compared with every MML
footprint whose box touches; the MML footprint covering the largest share of the OSM
footprint wins if it covers ≥ 30 %.

**Storeys rule (ours).** MML "3+" → 3. MML "1–2" → 1 for holiday/other uses (sheds,
saunas) or a small OSM type (shed, garage, carport, hut, roof, sauna, barn), else 2. No
match → default by OSM type: small types 1, apartments/church 3, else 2. Own overrides
are in `data/world/height-overrides.json` (schema `HeightOverridesFile`, #130): the church
(6 storeys, shown only if its voxel model fails to load) and the water tower, which has no
OSM footprint and is added as a 12 m square block of 10 storeys (guessed).

**Result (2026-12-24).** 1 728 OSM buildings, 1 907 MML buildings in the padded box.
1 604 matched (93 %), median overlap 0.68 (10th percentile 0.47). Storeys: 1 → 674,
2 → 1 020, 3 → 34. Only 33 MML buildings in the centre are "3+". The 124 unmatched are
almost all `building=yes` (53 with some overlap under 30 %, 71 with none).

## 2c. Voxel models in the viewer (#130)

`build-grid` reads `apps/world/public/models/index.json` and writes each model's grid
position, angle and the building number it replaces into `grid.json` (`models`). The viewer
loads every `.vox` with three.js `VOXLoader`, greedy-meshes it (`buildMesh`), bakes the
placement into the geometry (origin voxel → grid metres, turned by **+angle**, height ×
`heightScale` like the boxes) and merges all models into one mesh: one draw call. Once loaded,
the replaced buildings' boxes are squashed to nothing; if a model fails, its box stays.
`?model=<slug>` starts the view over a model.

Measured (desktop Chrome, 2026-12-24): 3 models, 94 KB of `.vox`, 17 496 triangles, 77 ms
from start of load to mesh in the scene, 60 fps. The boxes are 20 859 instances
(250 k triangles), so the models add ~7 %. No `.glb` export needed yet.

## 3. Pipeline

1. **Bbox.** Town centre 63.512–63.533 N, 22.512–22.552 E (≈ 2.3 × 2.0 km) covers all
   149 centre places. The prototype can start with the smaller bbox in #105.
2. **Fetch** (offline script, one request, polite): OSM buildings, highways, water,
   landuse. Later: MTK `rakennus` for the same bbox.
3. **Project** to metres. A local equirectangular projection around the centre is
   accurate enough at 2 km; use EPSG:3067 (TM35FIN) only when joining MML data.
4. **Height** per footprint, first match wins:
   1. our own override (e.g. church tower, water tower);
   2. OSM `building:levels` / `height` (none today);
   3. MTK storey class (1–2 → 2, 3+ → 3);
   4. default by OSM type (house 1.5, residential 2, church 4 + tower, shed 1).
      Height in cells = storeys × 3 m ÷ cell size.
5. **Rasterise** to a grid of 4 m cells (≈ 575 × 525 = 300k cells for the big bbox):
   ground type per cell, building id + height. 2 m cells look better but cost 4×; start
   with 4 m.
6. **Save** a compact grid (typed arrays as binary or run-length JSON). It is derived
   from OSM, so a public grid file is a derived database under ODbL: publish it with the
   ODbL notice.
7. **Render** (section 4). Place markers from our located places, each linking to its
   page on nykarlebyvyer.nu.

**Historic mode** (later). A year slider shows only buildings standing that year. Needs:
(a) a place → footprint link (OSM way id) for named buildings; (b) built/demolished
years extracted from pages, with `sourceUrl`; (c) for buildings that are gone, a
footprint from somewhere (owner + site owner decision). Buildings with no years are
shown in every year, greyed out.

## 4. Engine options

| Option                                                                                       | Fit                                                                                                                                                                                                                                                                                     | Phones         | Verdict                               |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------- |
| **three.js**: orthographic or low-FOV camera, `InstancedMesh` boxes, nearest-filter textures | Plain TS/npm, works in Vite and inside a PWA; a canvas island in the Foldkit app                                                                                                                                                                                                        | WebGL, good    | **Recommended**                       |
| Babylon.js                                                                                   | Also TS, more engine (physics, GUI) than we need, larger                                                                                                                                                                                                                                | good           | Fine, but heavier                     |
| Godot web export                                                                             | Separate tool and language; WebGL 2 only; threads need COOP/COEP headers unless built without them (4.3+) ([Godot docs](https://docs.godotengine.org/en/4.4/tutorials/export/exporting_for_web.html), [4.3 report](https://godotengine.org/article/progress-report-web-export-in-4-3/)) | heavy download | Only if this becomes a full game      |
| Canvas 2D, 2.5D                                                                              | No dependency; draw roofs offset by height                                                                                                                                                                                                                                              | very good      | Good fallback, hard to rotate or tilt |

**Why three.js.** Same language and tooling as the rest of the repo, one `InstancedMesh`
per tile type draws the whole town in a few draw calls, orthographic top-down camera is
built in, and it can be mounted as a canvas the Foldkit app owns. Foldkit keeps the
state (camera centre, zoom, selected place, year) in the Model; the renderer is an
imperative island that receives that state and sends clicks back as Messages. Rendering
lives in `apps/world` first, and moves into `apps/web` only once it is proven on phones.

## 5. Effort and risk

Effort (one agent each):

- Prototype from OSM with default heights (#105): ~1 day.
- MTK heights joined to footprints: ~½ day once the API key or file mirror is sorted.
- Own pixel tile set (ground, roofs, walls; 16×16): ~½ day.
- Place → footprint links for the ~50 most mentioned buildings: ~½ day + owner review.
- Historic mode: several days, mostly data (years, gone buildings).

Risks:

1. **No heights in OSM.** Mitigated by MTK classes and defaults; a flat-looking town is
   still fine in top-down.
2. **Historic buildings without footprints.** Depends on maps we may not trace.
3. **Licences.** Keep OSM (ODbL) and MML (CC BY 4.0) attribution visible; never push
   MML data into OSM; never copy nykarlebyvyer.nu maps.
4. **Phone performance.** 300k cells is fine with instancing, but merge per building,
   not per cell, and render at low resolution (which also gives the pixel look).
5. **Overpass flakiness.** Cache the fetch result in the repo-side data folder of
   `apps/world`; fetch rarely.

## Follow-up issues (ordered)

1. #105 prototype, adjusted: default heights by type (OSM has none), low-res pixel
   render, retry Overpass with a long pause.
2. MTK building classes → storey heights joined to OSM footprints (API key or kapsi file).
3. Link the most mentioned buildings in `places.json` to OSM way ids.
4. Own pixel tile set and palette (ground, roofs, walls), original art.
5. Extract built/demolished years for buildings (skill version bump) for historic mode.
6. Ask the site owner whether building outlines may be traced from the map pages.
