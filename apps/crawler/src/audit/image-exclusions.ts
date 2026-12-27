// Part of check 3 (places): every entry in data/sources/image-place-exclusions.json (#382) still
// applies, i.e. its image is on a crawled page and that page's image fact names its place.
import type { AuditFinding } from "@tuttemuj/schema";
import type { AuditData } from "./load.ts";

const WHERE = "sources/image-place-exclusions.json";
const norm = (name: string) => name.trim().toLowerCase();

export function checkImagePlaceExclusions(data: AuditData): AuditFinding[] {
  const facts = new Map(data.pages.map(({ page }) => [page.sourceUrl, page.images ?? []]));
  // Image URL -> the (lower-case) place names its image facts give, over every page showing it.
  const namesOf = new Map<string, Set<string>>();
  for (const entry of data.frontier) {
    if (entry.status !== "fetched") continue;
    (entry.images ?? []).forEach((image, i) => {
      const names = namesOf.get(image.url) ?? new Set<string>();
      const fact = facts.get(entry.url)?.find((f) => f.image === i + 1);
      for (const name of fact?.places ?? []) names.add(norm(name));
      namesOf.set(image.url, names);
    });
  }
  const finding = (kind: string, detail: string): AuditFinding => ({
    check: "places",
    severity: "error",
    kind,
    detail,
    where: WHERE,
  });
  return data.imagePlaceExclusions.flatMap((x) => {
    const names = namesOf.get(x.imageUrl);
    if (names === undefined)
      return [finding("image-exclusion-no-image", `${x.imageUrl} is on no crawled page`)];
    if (!names.has(norm(x.place)))
      return [
        finding("image-exclusion-no-place", `no image fact for ${x.imageUrl} names "${x.place}"`),
      ];
    return [];
  });
}
