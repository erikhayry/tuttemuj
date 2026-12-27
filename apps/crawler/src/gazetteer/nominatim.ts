// Name search in OpenStreetMap (Nominatim), limited to the Nykarleby area. Used only by
// `places:propose-next` to give Claude candidates; nothing found here becomes a location until the
// user confirms it in the coords tool.
//
// Nominatim's usage policy: at most one request a second, an honest User-Agent, no bulk jobs. We
// wait 4 s, like the polite crawl (CLAUDE.md, #282). A batch of 20 places is about 40 requests,
// so about 3 minutes.
import { setTimeout as sleep } from "node:timers/promises";
import { Schema } from "effect";

const ENDPOINT = "https://nominatim.openstreetmap.org/search";
/** west, north, east, south: the same box as `GeoPoint`. */
const VIEWBOX = "21.7,63.75,23.2,63.3";
const GAP_MS = 4000;

const NominatimHit = Schema.Struct({
  lat: Schema.NumberFromString,
  lon: Schema.NumberFromString,
  category: Schema.String,
  type: Schema.String,
  display_name: Schema.String,
  osm_type: Schema.String,
  osm_id: Schema.Number,
});
const decodeHits = Schema.decodeUnknownSync(Schema.Array(NominatimHit));

export type OsmHit = {
  lat: number;
  lng: number;
  /** e.g. "place/hamlet", "building/train_station". */
  type: string;
  name: string;
  osmUrl: string;
};

let last = 0;

export async function searchOsm(query: string, userAgent: string): Promise<OsmHit[]> {
  const wait = last + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const url = new URL(ENDPOINT);
  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "5",
    bounded: "1",
    viewbox: VIEWBOX,
    "accept-language": "sv",
  }).toString();
  const res = await fetch(url, { headers: { "User-Agent": userAgent } });
  if (!res.ok) throw new Error(`Nominatim ${res.status} for "${query}"`);
  return decodeHits(await res.json()).map((h) => ({
    lat: h.lat,
    lng: h.lon,
    type: `${h.category}/${h.type}`,
    name: h.display_name,
    osmUrl: `https://www.openstreetmap.org/${h.osm_type}/${h.osm_id}`,
  }));
}
