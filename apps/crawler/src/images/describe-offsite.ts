/**
 * Images that are likely not of Nykarleby (#397). Batch 30 got about 11 of 60 images from Vasa,
 * Oregon, Kronstadt, Pedersöre…: pages about places the app does not cover. `images:describe-next`
 * ranks them last in their tier (describe-candidates.ts); it never drops them.
 *
 * `vykort/ILL/` images (#410) count as offsite too: story pages pull them into the queue, but of the
 * 60 described by batch 34, 49 (82 %) got no Nykarleby place, against 8 % for other postcards.
 */
import type { GeoPoint } from "@tuttemuj/schema";
import type { DescribeCandidate } from "./describe-candidates.ts";

/** Nykarleby town centre (torget), the point "far away" is measured from. */
const CENTRE = { lat: 63.5225, lng: 22.53 };
/** Every gazetteer place lies within ~25 km of the centre (Jeppo, Munsala, the outer skerries). */
const FAR_KM = 30;
/** The postcard folder whose images mostly show other towns (#410). */
const OFFSITE_FOLDER = "/vykort/ILL/";

/** Great-circle distance in km (haversine). */
const km = (a: GeoPoint, b: GeoPoint) => {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

/**
 * `offsite(canonical)(c)` is true when the image's located places are all far from Nykarleby, or
 * when every place it names is `unmatched` (no coordinates, no gazetteer name, as `factPlaces` in
 * describe-output.ts shows it). An image whose facts name no place falls back to the page's places.
 * An image or page that names no place at all is not offsite: nothing says where it is.
 * An image in `OFFSITE_FOLDER` is always offsite, whatever its page names (#410).
 *
 * `canonical` is `canonicalName` (gazetteer/canonical.ts), passed in so this file stays pure.
 */
export const offsite =
  (canonical: (name: string) => string | undefined) =>
  (c: DescribeCandidate): boolean => {
    if (c.image.url.includes(OFFSITE_FOLDER)) return true;
    if (c.located.length > 0) return c.located.every((p) => km(CENTRE, p) > FAR_KM);
    const factNames = c.fact?.places ?? [];
    const places =
      factNames.length > 0
        ? factNames.map((n) => c.page.places.find((p) => p.name === n) ?? { name: n })
        : c.page.places;
    if (places.length === 0) return false;
    return places.every((p) => {
      if ("geo" in p && p.geo) return km(CENTRE, p.geo) > FAR_KM;
      const alts = "alternateNames" in p ? (p.alternateNames ?? []) : [];
      return [p.name, ...alts].every((n) => canonical(n) === undefined);
    });
  };
