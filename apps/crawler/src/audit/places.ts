// Check 3: located places inside the Nykarleby bounds the API uses, and no two different places on
// the exact same point. Allowed on one point: a place and its street address, names merged into one
// place (place-merges.json, or one entity in places.json), and groups in shared-points.json.
import type { AuditFinding, GazetteerEntry } from "@tuttemuj/schema";
import type { AuditData } from "./load.ts";

/** The bounds of `GeoPoint` in packages/schema (the API's `nearby` uses the same latitudes). */
export const BOUNDS = { minLat: 63.3, maxLat: 63.75, minLng: 21.7, maxLng: 23.2 };

const inBounds = (p: { lat: number; lng: number }) =>
  p.lat >= BOUNDS.minLat &&
  p.lat <= BOUNDS.maxLat &&
  p.lng >= BOUNDS.minLng &&
  p.lng <= BOUNDS.maxLng;

/** A building and an address (or any place and an address) on one point is expected. */
const isAddressPair = (a: GazetteerEntry, b: GazetteerEntry) =>
  (a.kind === "address") !== (b.kind === "address");

/** Group ids per name: two names in one group may share a point. */
function groupsOf(data: AuditData) {
  const groups = new Map<string, Set<string>>();
  const add = (name: string, group: string) => {
    const key = name.toLowerCase();
    groups.set(key, (groups.get(key) ?? new Set()).add(group));
  };
  for (const p of data.places) for (const n of p.gazetteerNames) add(n, `entity:${p.id}`);
  data.placeMerges.forEach((m, i) => {
    for (const n of m.names) add(n, `merge:${i}`);
  });
  data.sharedPoints.forEach((s, i) => {
    for (const n of s.names) add(n, `shared:${i}`);
  });
  return (a: string, b: string) => {
    const ga = groups.get(a.toLowerCase());
    const gb = groups.get(b.toLowerCase());
    return ga !== undefined && gb !== undefined && [...ga].some((g) => gb.has(g));
  };
}

export function checkPlaces(data: AuditData): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const out = (detail: string, where: string) =>
    findings.push({ check: "places", severity: "error", kind: "outside-area", detail, where });
  const together = groupsOf(data);

  const byPoint = new Map<string, GazetteerEntry[]>();
  for (const g of data.gazetteer) {
    if (!g.location) continue;
    const point = `${g.location.lat},${g.location.lng}`;
    if (!inBounds(g.location)) out(`${g.name} at ${point}`, "gazetteer.json");
    byPoint.set(point, [...(byPoint.get(point) ?? []), g]);
  }
  for (const [point, entries] of byPoint)
    for (let i = 0; i < entries.length; i++)
      for (let j = i + 1; j < entries.length; j++) {
        const [a, b] = [entries[i], entries[j]];
        if (!a || !b || isAddressPair(a, b) || together(a.name, b.name)) continue;
        findings.push({
          check: "places",
          severity: "error",
          kind: "same-point",
          detail: `"${a.name}" (${a.kind}) and "${b.name}" (${b.kind}) both at ${point}`,
          where: "gazetteer.json",
        });
      }
  for (const s of data.sharedPoints)
    if (s.todo)
      findings.push({
        check: "places",
        severity: "warning",
        kind: "shared-point-todo",
        detail: `${s.names.join(" + ")}: ${s.note}`,
        where: "sources/shared-points.json",
      });
  for (const { file, page } of data.pages)
    for (const p of page.places)
      if (p.geo && !inBounds(p.geo)) out(`${p.name} at ${p.geo.lat},${p.geo.lng}`, file);
  for (const s of data.scenes)
    if (s.camera && !inBounds(s.camera.location))
      out(`camera of ${s.url} outside the area`, "derived/image-scenes.jsonl");
  return findings;
}
