# Historic town lots (tomt nr): can we map them?

Issue #147 (part of #97, follows #115). Research only: nothing was downloaded or traced.

**Short answer: yes.** The lot numbers can be mapped well enough (about 10–20 m) to place
buildings. The best maps are already on nykarlebyvyer.nu, fitted onto a modern street map.
The best openly licensed map is Gyldén's 1841 plan in Doria. Either way we need **two lot
layers** (before and after the 1858 fire), because the town was renumbered after the fire.

## 1. How many places give a lot number

Counted on 2026-12-24 over `data/pages/**/*.json`. A place matches when its `name`, `address`
or `description` contains `tomt[en] [nr|nummer|n:o] <n>`.

| What                                      | Count                                       |
| ----------------------------------------- | ------------------------------------------- |
| Place mentions with a lot number          | 409                                         |
| Pages with at least one                   | 181                                         |
| Distinct place names                      | 335                                         |
| … of which in the gazetteer and located   | 76                                          |
| … in the gazetteer, no location           | 183                                         |
| … not in the gazetteer                    | 76                                          |
| Distinct lot numbers                      | 115 (376 mentions ≤ 113, 33 mentions > 113) |
| Mentions that also give a kvarter (block) | 21                                          |

So it is not just the ~25 buildings from #115: **about 260 place names could get a point**
from a lot layer. Where the lot number sits: `address` 228, `name` 70, `description` 47.

A rough check for a year next to the mention (first year in the place JSON or page title)
gives 56 before 1858, 228 from 1858 on and 125 with no year. This is only a heuristic, but it
shows that both numbering systems are in use. When we match, the street name usually tells
us which system it is, because the streets before and after 1858 have different names.

## 2. Which maps show lots

### Numbering systems

| Period        | Map                                                               | Lots                                         | Notes                                                                   |
| ------------- | ----------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------- |
| 1649/1651     | Claes Claesson                                                    | courtyards numbered                          | Too early, and the grid was redrawn later                               |
| 1750–51       | Gullic Wislander (renovated by Fillmer 1759, Holm 1806)           | 113 lots, owner list                         | The base of all plans up to 1858                                        |
| 1841          | C. W. Gyldén, printed (31 Finnish towns, 1837–43)                 | lot numbers (JYX subject "tonttien numerot") | Used by the site for the owner list 1810–1858                           |
| 1842          | O. W. Kjellman (Riksarkivet), Wislander base + new lots           | lots                                         | In colour on the site, nine parts                                       |
| 1858/1875     | Edelfelt's plan after the 1858 fire, printed by Lindhagen in 1875 | **kvarter + tomt**                           | Today's centre largely follows this grid (per the site's overlay pages) |
| 1907/1912     | Th. Heikel                                                        | new blocks in the north and east             | Insurance plan "1900ra" builds on it                                    |
| 1948, 1971–75 | town plans                                                        | lots and buildings                           | Probably still under copyright                                          |
| today         | MML cadastral map                                                 | property IDs                                 | `893-…-kvarter-tomt`, not the same numbers as in 1858                   |

### Sources

| Source                                                                                                                                                                                                                                                                            | What                                                                                                                                              | Licence                                                                                                                                                                                                                                                                                                                                                                                   | Georeferenced?                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| nykarlebyvyer.nu `sidor/karta/`                                                                                                                                                                                                                                                   | Gyldén 1841 (`1841deta`, with lot numbers added), Lindhagen 1875 (`1875linr`, kvarter and tomt numbers), Holm 1806, Kjellman 1842, Wislander 1750 | The site owner's. **Tracing needs their OK**                                                                                                                                                                                                                                                                                                                                              | **In effect yes**: `18411991`, `18751992`, `417592` and `1751_2023` lay the 1841, 1858 and 1750 plans over the town's address map from the 1990s or 2023 |
| Doria (National Library), [Plan af Nycarleby 1841, Gyldén](https://doria.fi/handle/10024/59016)                                                                                                                                                                                   | Printed plan                                                                                                                                      | Search snippets say public domain. Doria returned 403 to our fetch, so check this by hand                                                                                                                                                                                                                                                                                                 | No                                                                                                                                                       |
| [JYX historical maps](https://jyx.jyu.fi/handle/123456789/21536)                                                                                                                                                                                                                  | Same 1841 plan, plus surveys of estates from the 1840s                                                                                            | Not confirmed (the site returned 503)                                                                                                                                                                                                                                                                                                                                                     | No                                                                                                                                                       |
| Kansallisarkisto / Astia ([Astia](https://kansallisarkisto.fi/en/astia-service))                                                                                                                                                                                                  | Original of Kjellman 1842 and the land-survey archive                                                                                             | Digitised material is CC BY per [their JHS 189 policy (2024 statement)](https://api.hankeikkuna.fi/asiakirjat/c10affec-f24c-453e-8e11-1f3903ad6c63/b8f6a8dd-412f-43d8-aa77-5b37d23825b0/LAUSUNTO_20241129054232.PDF) and [a 2021 slide deck](https://www.hel.fi/hel2/tietokeskus/data/dokumentit/HelLovesDev/2021_arkistojen_aarteet/Tomi_Ahoranta_Kansallisarkisto.pdf). Check each item | No                                                                                                                                                       |
| MML old maps on Paituli ([press release 2024](https://www.sttinfo.fi/tiedote/70246418/yli-30-000-vanhaa-karttaa-jopa-150-vuoden-takaa-nyt-paikkatietona?publisherId=69817990), [parish map dataset](https://research.fi/en/results/dataset/10bb6f28-7423-4aee-b89b-b3090e7410ff)) | Parish maps, Senate maps, topographic maps                                                                                                        | CC BY 4.0                                                                                                                                                                                                                                                                                                                                                                                 | Yes, but at 1:20 000 and smaller: **no lot numbers**. Useful only as a check                                                                             |
| MML cadastral index map ([vector](https://www.maanmittauslaitos.fi/en/node/15436), [WFS](https://avoindata.suomi.fi/data/en/apiset/nls-fi-inspire-download-service-wfs-for-cadastral-parcels/resource/b423eff1-8d05-44ff-b25b-e44ffe582a28))                                      | Today's property boundaries and IDs                                                                                                               | [CC BY 4.0](https://www.maanmittauslaitos.fi/en/opendata-licence-cc40)                                                                                                                                                                                                                                                                                                                    | Yes. Good ground control for the 1858 grid, but the numbers have changed                                                                                 |
| Nykarleby stad's own plan maps                                                                                                                                                                                                                                                    | Not found online (searched nykarleby.fi and the web)                                                                                              | –                                                                                                                                                                                                                                                                                                                                                                                         | –                                                                                                                                                        |

Finna (`finna.fi`, `api.finna.fi`) blocked our requests (Cloudflare), so its catalogue was not
searched. A human in a browser could search it for "Nykarleby karta".

## 3. Recommended approach

1. **Ask the site owner** if we may georeference their overlay pages (`18411991` for 1841 and
   `18751992` for 1858) and read lot centroids from them. These pages are already fitted to a
   modern map, so they need the least work and are the most accurate. If the answer is no,
   use Gyldén 1841 from Doria (public domain) for the old lots and Lindhagen 1875 (printed
   in 1875, out of copyright by age) for the 1858 lots.
2. **Georeference** each plan in QGIS (Georeferencer, Helmert or 1st-order polynomial) with
   about 10 control points that still exist: the church, the bridge abutments, the mouth of
   the town brook, and street corners that survived. The 1858 grid largely matches today's streets,
   so the MML cadastral map or OSM works as the target there. For 1841, use the overlay or
   the church and the river bank.
3. **Digitise only lot centroids** (points, not outlines) into `data/sources/town-lots.json`:
   `{ plan: "1841" | "1858", kvarter?: number, lot: number, streets?: string[], lat, lng, accuracyM, sourceUrl }`.
   `sourceUrl` is the map page the point was read from. About 140 points for 1841 and about
   200 for 1858.
4. **Match** in `pnpm data:rebuild`: a place with `tomt nr N` (and `kvarter K`) gets the lot
   point. The plan comes from the year or street name in the mention, otherwise from the page
   date. If the plan is unclear, leave the place unlocated and list it. Mark the result as
   `source: "town-lot"` so the UI can say "approximate (historic lot)".
5. Add a `TownLot` Effect Schema in `packages/schema` with the first data. That belongs to the
   implementation PR, not this one.

### Effort

| Step                                             | Time                                                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------- |
| Owner OK plus picking map images                 | 15 min of the owner's time                                             |
| Georeference one plan                            | 1–2 h                                                                  |
| Digitise centroids                               | 2–3 h per plan (could be shared with a helper tool like `apps/coords`) |
| Schema, matcher, rebuild                         | 2–3 h (an agent can do this)                                           |
| Check 20 random matches against the site's pages | 30 min                                                                 |

That is about 1 day for both plans. 1858 alone gives the most mentions (about 228) for about half
the work.

## 4. Owner decisions

1. May we ask the site owner to let us trace the overlay maps? Or should we use only public-domain
   maps (Doria 1841, Lindhagen 1875)?
2. Which plan first: 1858 (more mentions, matches today's streets) or 1841?
3. Is "approximate, about 20 m" good enough for v1 buttons ("Vem bodde här?") if the UI says so?
4. Who digitises: the owner by hand in QGIS, or a small click tool in `apps/coords` that writes
   `town-lots.json`?

## Notes

- Nothing was traced and no map was downloaded. Only the site's derived page facts (titles,
  summaries, place fields) were read.
- Numbers come from a one-off script over `data/pages`. Run it again after more extract batches.
