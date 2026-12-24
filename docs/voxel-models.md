# Voxel models of Nykarleby buildings

Chunky, pixel-style 3D models of the town's key buildings for the GTA-1-style world (#97). All art is
original. It is generated from our own facts, an OpenStreetMap footprint and a palette.

## Pipeline

```
OSM way (footprint) ─┐
our page facts ──────┼─> data/world/models/<slug>.json ─> packages/voxel ─> apps/world/public/models/<slug>.vox
palette + guesses ───┘        (VoxelModelSpec)            (voxelize.ts)      + index.json (where it sits on the map)
```

Run it with `pnpm --filter @tuttemuj/voxel voxelize [--preview <dir>]`. It is offline and needs no requests.
`--preview` writes a PNG per model (an isometric view next to a top-down view). Don't commit previews.

## Formats

| Format                          | Good for                                                                            | Notes                                                                                                                                                                                                                                                                                           |
| ------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MagicaVoxel `.vox`              | Our output. Open and hand-edit in MagicaVoxel or Goxel. three.js loads it directly. | Chunks `MAIN{SIZE, XYZI, RGBA}`. 1 byte per coordinate, so at most 256 voxels per side and 255 colours ([spec](https://github.com/ephtracy/voxel-model/blob/master/MagicaVoxel-file-format-vox.txt)). We write visible voxels only, 13–59 KB per building.                                      |
| glTF / `.glb` with merged cubes | Engine-agnostic and fast to draw: one mesh per building.                            | Needs meshing. "Greedy meshing" merges same-colour faces into big quads ([0fps](https://0fps.net/2012/06/30/meshing-in-a-minecraft-game/)). The binary layout is in the [glTF 2.0 spec](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html). This is a follow-up, if the world needs it. |
| three.js `VOXLoader`            | Loading `.vox` into the world.                                                      | `three/examples/jsm/loaders/VOXLoader.js` ([example](https://threejs.org/examples/#webgl_loader_vox)). It gives one chunk per model to turn into a mesh.                                                                                                                                        |

## Tools that can be scripted

- **Our generator** (`packages/voxel`, TypeScript, no dependencies). Spec → grid → `.vox` and a PNG preview.
  Owning it keeps the art consistent and lets the nightly data feed it.
- **MagicaVoxel** ([ephtracy.github.io](https://ephtracy.github.io/)) is free but not scriptable. Use it to
  hand-polish a generated `.vox` (porches, signs).
- **Goxel** ([goxel.xyz](https://goxel.xyz/)) is open source and exports `.vox`, glTF and OBJ. Recent versions
  add command-line export and JS scripting (check before relying on it). That could convert our `.vox`
  to `.glb` without writing our own mesher.
- **Blender** can import `.vox` with an add-on and export glTF. That's heavier. Use it only for one-off
  renders.

## From footprint to model (what `packages/voxel` does)

1. **Footprint.** Copy the OSM way's outline into the spec, so the build stays offline and reproducible.
   Tags that help when they exist are `building:levels`, `roof:shape` and `height`
   ([OSM Simple 3D Buildings](https://wiki.openstreetmap.org/wiki/Simple_3D_Buildings)). In Nykarleby most
   buildings have only `building=yes` (traced from Bing), so floors and roof come from our pages instead.
2. **Align.** Project lat/lng to metres around the centroid. Rotate so the longest wall runs along x, so
   walls are straight voxel rows, not stairs. `index.json` stores the angle and origin, so the world can
   turn the model back.
3. **Rasterize** at 1 voxel = 0.5 m. Every model uses the same scale. Grow the mask by the overhang for
   the roof.
4. **Roof.** The height rises with distance from the edge. _Gable_ and _mansard_ measure across each
   wing's narrow side, so cross and L plans get a ridge per wing with vertical gable ends. Where wings
   meet, that is capped by the distance to the nearest eave wall (a long wall of a wing), so the ridges
   join with a valley inside and a hip outside instead of a lump. _Hip_ uses a Chebyshev distance field
   from every wall. _Flat_ stays at 0. One rule covers any plan shape.
5. **Paint.** Walls, corner and eave trim, window rows mid-floor about every 3 m, a door on one long
   side, a brick chimney on the ridge, and a square tower with louvres and a stepped spire. Only voxels
   with an empty neighbour are exported. `towers` takes any number of towers (Normen has two).
6. **Bridges** (`shape: "bridge"`). OSM draws a bridge as a line, so the spec holds a rectangle built
   around it. The generator lays a plank deck at `bridge.deck` metres, railings on the long sides and
   stone piers between `bridge.spans` spans. z = 0 is the water.

## Data rules

- Footprints are © OpenStreetMap contributors, ODbL ([copyright](https://www.openstreetmap.org/copyright)).
  Credit OSM wherever the world is shown.
- Specs hold only numbers, colours, our short "fact" words and `sourceUrl`s. They never hold page text.
  Each guessed value is listed in `guesses` as `{ field, guess: true, evidence }` for the owner to check.
- A building that is gone gets `historic: true` and the `years` the pages give (`built`, `gone`).
  Both are copied to `index.json`, so the world can show it as a "then" model.
- Colours are judged from what pages state (e.g. "gul kyrka", "vitt hus och brutet tak av rött tegel"),
  and since #180 from the site's photos (see "Photo facts" below).
- A value seen in a photo gets a `sources` entry with `imageUrl` (the image), `sourceUrl` (its page) and
  `photoYear` when known. Its `guess` mark is dropped only when the photo shows it.
- Overpass was overloaded when the footprints were fetched. Two small bbox calls to the OSM API
  (`/api/0.6/map`) were used instead.

## The first three

| Model             | OSM way                   | Size (voxels) | Roof                 | Notes                                                                     |
| ----------------- | ------------------------- | ------------- | -------------------- | ------------------------------------------------------------------------- |
| `nykarleby-kyrka` | 122048817 (tagged church) | 91×62×71      | gable per arm, green | Cross plan, west tower 20 m + spire 14 m (guessed), yellow walls          |
| `radhuset`        | 120878831 (untagged)      | 56×61×27      | gable, red (guessed) | L plan (1729 part + 1852 wing), yellow, one floor (guessed)               |
| `kuddnas`         | 122056967 (untagged)      | 46×26×23      | mansard, red tile    | White rendered log house. The two wings the pages mention are not in OSM. |

## The next six (#129)

| Model                     | OSM way                       | Size (voxels) | Notes                                                                                   |
| ------------------------- | ----------------------------- | ------------- | --------------------------------------------------------------------------------------- |
| `kuddnas-gula-byggningen` | 122056959 (untagged)          | 40×30×23      | The yellow wing with the big hall, 25 m NE of the main house (which building: guessed)  |
| `kuddnas-flygel`          | 122056960 (untagged)          | 30×20×19      | The second wing, 24 m SE of the main house (which building and colour: guessed)         |
| `juthbacka`               | 121116409 (untagged)          | 46×28×20      | Yellow manor from 1821. Floors and roof guessed                                         |
| `storbron`                | 37274034 (road, surface wood) | 140×22×10     | Bridge, 68 m. Built 1815–1817, rebuilt since. Deck height and spans guessed             |
| `gamla-apoteket`          | 120878824 (today's building)  | 69×35×22      | `historic`: 1860–1995 (burned). White rendered, one storey. Outline is today's building |
| `normen`                  | 120878702 (untagged)          | 78×62×41      | Light yellow stone school (1906–1908), two storeys, red tile roof, two towers           |

No windmill yet: no page gives a windmill's place, and none is said to still stand (one is drawn on
Kjellman's 1842 map). Footprints came from five small OSM API
calls, one at a time (three `map` bboxes, two `way/full`).

## Round 3 (#162)

**Wings.** A spec can give `footprint.wings`: rectangles (`from`, `to`, `width` in metres) that replace the
polygon as the plan. The polygon still sets the turn and origin. The church now uses three wings (nave,
transept, chancel) drawn along its OSM walls, so it reads as a cross from above again, with one ridge per
arm and clean valleys where they meet.

**Juthbacka.** Way 121116409 stays as the 1821 main house: a plain 21×12 m block, 2 m from our point. The
L-shaped way joined to it (29×29 m) and the 36×18 m building 25 m west fit the 1980s hotel better.

The next ten most-mentioned buildings that still stand and have an OSM link (`data/sources/place-osm.json`):

| Model               | OSM way    | Size (voxels) | Notes                                                                                 |
| ------------------- | ---------- | ------------- | ------------------------------------------------------------------------------------- |
| `seminariet`        | 122048773  | 208×166×34    | White, two storeys (1873–75). The OSM outline is today's whole school complex         |
| `brostugan`         | 122048835  | 22×18×18      | Small yellow timber café from 1817                                                    |
| `kraftverket`       | 117374007  | 36×30×26      | Power house (1925–26, rebuilt 1984). Which of two buildings, colour and roof: guessed |
| `tullhuset`         | 121116609  | 60×20×17      | Low red wooden house from about 1817, tile roof; the museum                           |
| `majniemi`          | 1555299249 | 20×16×16      | Topelius' red cottage with white corners on Alörn (OSM building 14 m off)             |
| `ambetshuset`       | 120878697  | 94×101×27     | Town office from 1979–80, yellow on the town model; floors and roof guessed           |
| `klockstapeln`      | 1555946302 | 12×12×35      | Bell tower from 1702, copper roof; heights guessed                                    |
| `de-gamlas-hem`     | 117374009  | 56×51×33      | Lybeck's house turned old people's home, two floors; colour guessed                   |
| `asgard`            | 120878764  | 52×28×27      | Fire brigade house from 1893–94, yellow, small tower on the roof                      |
| `jarnvagsstationen` | 136458168  | 36×26×20      | Station from 1948–49, red today                                                       |

Skipped: `vattentornet` (a 60 m water tower needs a new shape), `sjukhuset` (its first part was torn
down in 2019, so the OSM outline is unclear), and linked places whose building is gone (Samskolan,
Karleborg, Kristliga folkhögskolan's main building, Wiks hotell). Footprints came from ten small
`way/full` calls and one `map` bbox at Juthbacka, one at a time; Overpass was at capacity.

## Round 4 (#174)

**Per-wing height and roof.** A wing can set its own `height` (wall height in metres) and `roof`. Wings
that share both form one part with one mask and roof. Parts are painted lowest first, so a taller part
covers where a lower one runs into it, and its gable stands above the lower roof. The church's chancel
now has 5 m walls instead of 7 m (guessed). Door and chimney go on the first part.

**Water tower** (`shape: "waterTower"`). A round shaft with a door, a 45° flared underside, a wider tank
with a window band under its top rim, and a low cone for a cap. OSM has the tower only as a point
(`man_made=water_tower`), so the spec gives `footprint.osmNode` and a 16 m square drawn round it.

| Model          | OSM            | Size (voxels) | Notes                                                                                                     |
| -------------- | -------------- | ------------- | --------------------------------------------------------------------------------------------------------- |
| `vattentornet` | node 438696662 | 36×34×124     | 60 m tall (page: "a bit over 60 m"), built 1963–64, café at the top. Shaft, tank, cap and colours guessed |

The footprint came from one OSM API `map` bbox call.

## Photo facts (#180)

30 photos were looked at (fetched politely one at a time to a temp folder, deleted right after; only our
own words are stored). Newest photos first, so colours match today's look.

| Model                     | From photos (year)                                                                |
| ------------------------- | --------------------------------------------------------------------------------- |
| `asgard`                  | 2 floors (was 1), hip roof, mustard walls, pale green roof, tower sizes (2004)    |
| `brostugan`               | Ochre walls, pale green-grey gable roof (2022, 2019)                              |
| `jarnvagsstationen`       | 1 floor, red walls, dark brown tile gable roof (2016)                             |
| `juthbacka`               | 2 floors, mansard roof, ochre walls (2022, 2006)                                  |
| `klockstapeln`            | Ochre walls, dark grey roof (not green), belfry and spire proportions (2025)      |
| `kraftverket`             | White walls, brown steep hip roof, 2 floors (2014, 2006)                          |
| `kuddnas-gula-byggningen` | 1 floor, yellow walls, light grey gable roof (2018)                               |
| `normen`                  | Pale yellow walls, hip roofs (2024)                                               |
| `nykarleby-kyrka`         | Dark grey roof (not green); tower and roof proportions (2024)                     |
| `radhuset`                | 1 floor (2018)                                                                    |
| `seminariet`              | Cream walls, brown-red trim, grey hip roofs (2007)                                |
| `tullhuset`               | Red walls, orange tile gable roof (2014)                                          |
| `vattentornet`            | Shaft 6 m, tank 19 m, cap and window band 2.5 m, light grey concrete (2024, 2021) |
| `ambetshuset`             | 3 floors, flat roof (about 1990, black and white)                                 |
| `gamla-apoteket`          | Hip roof (1987, black and white)                                                  |

No usable photo: `de-gamlas-hem` (1972 photo, building unclear), `kuddnas`, `kuddnas-flygel` (which
building unclear), `majniemi` (too far away), `storbron` (bridge out of frame). Proportions are read
from one photo each, so they are rough; perspective is not corrected.
