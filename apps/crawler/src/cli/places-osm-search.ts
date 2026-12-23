/**
 * One OpenStreetMap name search in the Nykarleby area, for `/coords-propose` when the gazetteer's
 * names find nothing (e.g. "Kovjoki järnvägsstation" for "järnvägsstationen i kovjoki").
 * Rate-limited like `places:propose-next`.
 *
 * Usage: pnpm --filter @tuttemuj/crawler places:osm-search "<query>" ["<query>" …]
 */
import { searchOsm } from "../gazetteer/nominatim.ts";

const userAgent =
  process.env.OSM_USER_AGENT ?? "TuttemujBot/0.1 (coordinate proposals; low volume, 1 req/s)";
const queries = process.argv.slice(2).filter((a) => a !== "--");
if (queries.length === 0) {
  console.error('Usage: places:osm-search "<query>" ["<query>" …]');
  process.exit(1);
}
const out = [];
for (const query of queries.slice(0, 10))
  out.push({ query, hits: await searchOsm(query, userAgent) });
console.log(JSON.stringify(out, null, 2));
