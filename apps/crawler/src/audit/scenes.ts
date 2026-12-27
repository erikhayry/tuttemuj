// Check 5: image scenes (data/derived/image-scenes.jsonl). Listed only: a batch agent appends to the
// file, so it is never edited here.
import {
  type AuditFinding,
  ERA_CLASH_YEARS,
  eraClashes,
  type GazetteerEntry,
  sameAsCycles,
} from "@tuttemuj/schema";
import { type AuditData, distanceM } from "./load.ts";

/** A camera point further than this from every place it was worked out from is suspect. */
export const MAX_CAMERA_DISTANCE_M = 2000;

const WHERE = "derived/image-scenes.jsonl";

export function checkScenes(data: AuditData): AuditFinding[] {
  const byName = new Map<string, GazetteerEntry>();
  for (const g of data.gazetteer)
    for (const n of [g.name, ...(g.alternateNames ?? [])])
      if (!byName.has(n.toLowerCase())) byName.set(n.toLowerCase(), g);
  const findings: AuditFinding[] = [];
  const warn = (kind: string, detail: string) =>
    findings.push({ check: "scenes", severity: "warning", kind, detail, where: WHERE });

  // A page year 30+ years from the era we saw: builders show the decade instead (#358). Listed so
  // the page fact can be fixed at re-extraction. `[bild n]` is the n-th large image of the frontier.
  const imagesOf = new Map(data.frontier.map((e) => [e.url, e.images ?? []]));
  const sceneOf = new Map(data.scenes.map((s) => [s.url as string, s]));
  for (const { page } of data.pages)
    for (const f of page.images ?? []) {
      const url = imagesOf.get(page.sourceUrl)?.[f.image - 1]?.url;
      const scene = url === undefined ? undefined : sceneOf.get(url);
      if (eraClashes(f.year, scene))
        warn(
          "era-clashes-page-year",
          `${url} on ${page.sourceUrl}: page year ${f.year} is ${ERA_CLASH_YEARS}+ years from the ${scene?.era?.decade}s we saw`,
        );
      // The describer saw the picture contradict the page year (#362): builders drop it too.
      else if (f.year !== undefined && scene?.yearMismatch)
        warn(
          "year-mismatch-page-year",
          `${url} on ${page.sourceUrl}: page year ${f.year} does not fit the picture (yearMismatch)`,
        );
    }

  // Rows that name each other (#370): builders cope (`withSameAsCameras` visits each row once), but
  // a cycle means neither row is the original, so it is worth a look.
  for (const cycle of sameAsCycles(data.scenes))
    warn("same-as-cycle", `sameAs cycle: ${[...cycle, cycle[0]].join(" -> ")}`);

  for (const s of data.scenes) {
    for (const p of s.places)
      if (!byName.has(p.name.toLowerCase()))
        warn("place-not-in-gazetteer", `${s.url}: "${p.name}"`);
    if (s.aiGenerated && s.era)
      warn("ai-with-era", `${s.url}: AI-generated but dated ${s.era.decade}s`);
    if (s.aiGenerated && s.camera)
      warn("ai-with-camera", `${s.url}: AI-generated but has a camera point`);
    if (s.mirrored && s.camera?.bearing !== undefined)
      warn(
        "mirrored-with-bearing",
        `${s.url}: mirrored scan with a camera bearing (dropped by builders)`,
      );
    if (!s.camera) continue;
    const from = s.camera.fromPlaces.map((n) => byName.get(n.toLowerCase())?.location);
    const located = from.filter((l) => l !== undefined);
    if (located.length === 0) {
      warn(
        "camera-from-unlocated",
        `${s.url}: none of ${s.camera.fromPlaces.join(", ")} is located`,
      );
      continue;
    }
    const at = s.camera.location;
    const nearest = Math.min(...located.map((l) => distanceM(at, l)));
    if (nearest > MAX_CAMERA_DISTANCE_M)
      warn(
        "camera-far",
        `${s.url}: camera ${Math.round(nearest)} m from the nearest of ${s.camera.fromPlaces.join(", ")}`,
      );
  }
  return findings;
}
