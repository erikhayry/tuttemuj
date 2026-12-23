---

name: coords-propose
version: 1
description: Propose coordinates for the most-mentioned unlocated places from OpenStreetMap and from located places the pages put them next to, with the evidence for each. The user confirms every point in the coords tool. Use when the user asks to propose, suggest or find coordinates, e.g. "/coords-propose 20".
---

# Coords propose

Find a point for each of the next unlocated places (default 20, most mentioned first) and save it as a **proposal** in `data/sources/coord-proposals.json`. A proposal is not a location: `/coords` shows it prefilled and the user saves or skips it. So propose a point only when the evidence holds up, and say what it is.

## Rules

- **A point comes from exactly two sources**:
  - `osm`: an OpenStreetMap hit from the commands below, with its `osmUrl`: an object with one of the place's names, or a building at the exact address the pages give (a street without a house number is not enough).
  - `pages`: the coordinates of a **located** place in the context (`neighbours`, or a gazetteer entry for the page's address), when the pages say this place _is at_ or _right next to_ it ("the shop in the Lassfolk house", an address). Being mentioned on the same page is not enough.
- **Never use coordinates from memory**, from a web search, or by guessing a spot between places. If neither source gives a point, save the place without one.
- An OSM hit must fit: the name matches one of the place's names, its type fits the kind (hamlet or village for `village`, a building or amenity for `building`, and so on), and nothing in the facts or snippets contradicts it (wrong village, a namesake). With two plausible hits that the pages can't tell apart, propose none and name both in the evidence.
- `evidence`: at most 400 characters, in your own words. Say which hit or place and why it fits ("OSM hamlet Monäs in Munsala; the pages call it a village in Munsala"). **Never quote page text**: the snippets are only for reading.
- No point is a result too. Write why ("several farms with this name in different villages", "no OSM hit; the pages only say 'by the river'"). If the place is another name for a located place (`torsö` for `torsön`), use that place's point with source `pages` and say so. If it looks like another name for a place that has no point either (`bio scala` for `scala`), or names a river or area rather than a spot (`ån` for `nykarleby älv`), say so in the evidence and list it in the report: the fix is an alternate name in the gazetteer, not a point.

## Steps

1. Be on `main` and up to date: `git switch main && git pull --ff-only`. If that fails, say why and stop.
2. Run `pnpm --silent --filter @tuttemuj/crawler places:propose-next <count>`. It prints JSON per place: `facts` (what the analysed pages say), `neighbours` (located places on the same pages, with coordinates), `snippets` (page text around the name) and `osm` (hits for the place's names). It searches OSM at 1 request a second, so 20 places take about a minute. Don't save the output to a file: it holds page text.
3. When the names find nothing useful, try up to 3 other searches per place with `pnpm --silent --filter @tuttemuj/crawler places:osm-search "<query>" …`: a different word order or form ("Kovjoki järnvägsstation" for "järnvägsstationen i kovjoki"), the Finnish name if the pages give one, or the name of a building's street.
4. Write one draft per place to `.cache/coords/proposals.json`, an array of
   `{ "name": "<gazetteer name>", "location": { "lat": …, "lng": … }, "source": "osm" | "pages", "osmUrl": "https://www.openstreetmap.org/…", "evidence": "…" }`.
   Leave out `location`, `source` and `osmUrl` when there is no point. Use the coordinates exactly as the hit or the neighbour gives them.
5. Run `pnpm --silent --filter @tuttemuj/crawler places:propose-save`. It checks every draft (an unlocated gazetteer name, a point in the Nykarleby area, a source) and adds them to `data/sources/coord-proposals.json`. Fix the drafts and run it again if it complains.
6. Run `pnpm format`, then commit straight to `main` as `data: propose coordinates for N places` (data-only, so no branch or PR), listing in the body the places with a point and their source, and push.
7. Report in a few lines: how many points from OSM and from the pages, how many without, and any possible alternate names. Then tell the user to run `/coords`: places with a proposal come first, with the point in the field and links to check it on a map; Enter saves it.
