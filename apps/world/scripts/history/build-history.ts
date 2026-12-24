/**
 * Join building years to grid buildings for historic mode (#171):
 * place (buildingYears) → place-osm.json link → OSM way → building number in grid.json.
 * Writes data/history.json. Offline: `pnpm --filter @tuttemuj/world build-history`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  OsmCentre,
  PlaceEntity,
  PlaceOsmFile,
  type WorldBuildingYear,
  WorldHistory,
} from "@tuttemuj/schema";
import { Schema } from "effect";

const read = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const osm = Schema.decodeUnknownSync(OsmCentre)(read("../../data/osm-centre.json"));
const places = Schema.decodeUnknownSync(Schema.Array(PlaceEntity))(
  read("../../../../data/entities/places.json"),
);
const links = Schema.decodeUnknownSync(PlaceOsmFile)(
  read("../../../../data/sources/place-osm.json"),
);

// Same numbering as build-grid.ts: the nth OSM feature with a `building` tag is building n.
const buildingOf = new Map<number, number>();
osm.features
  .filter((f) => f.tags.building)
  .forEach((f, i) => {
    buildingOf.set(f.id, i + 1);
  });

const linkOf = new Map(links.linked.map((l) => [l.placeId, l]));
const buildings: WorldBuildingYear[] = [];
const demolishedNotUsed: Array<{ placeId: string; year: number }> = [];
let noLink = 0;
let outside = 0;

for (const p of places) {
  const years = p.buildingYears;
  if (!years) continue;
  const link = linkOf.get(p.id);
  const n = link?.osmType === "way" ? buildingOf.get(link.osmId) : undefined;
  if (!link) noLink++;
  else if (n === undefined) outside++;
  if (!link || n === undefined) continue;
  if (years.demolished) demolishedNotUsed.push({ placeId: p.id, year: years.demolished.year });
  if (!years.built) continue;
  buildings.push({
    building: n,
    osmWay: link.osmId,
    placeId: p.id,
    name: p.name,
    built: years.built.year,
    ...(years.built.circa ? { circa: true } : {}),
    sourceUrl: years.built.sourceUrl,
  });
}

const history = WorldHistory.make({ buildings, demolishedNotUsed });
writeFileSync(
  new URL("../../data/history.json", import.meta.url),
  `${JSON.stringify(history, null, 2)}\n`,
);
const dated = places.filter((p) => p.buildingYears).length;
console.log(
  `${dated} places with years: ${buildings.length} on a grid building, ${noLink} not linked to OSM, ${outside} outside the grid, ${demolishedNotUsed.length} demolished years not used.`,
);
