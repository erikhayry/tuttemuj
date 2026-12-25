// Turn a hand-written badge into the catalogue entry, and count what can earn it.
import { Badge, type Theme, type Viewpoint } from "@tuttemuj/schema";
import { Schema } from "effect";
import {
  type BadgeSpec,
  type ListedRule,
  type Selector,
  VIEWPOINT_BADGE_RADIUS_M,
} from "./badge-list.ts";
import type { Facts } from "./facts.ts";
import type { ViewpointPhotos } from "./viewpoint-photos.ts";

export type Inputs = {
  facts: Facts;
  /** theme → pages, or undefined while data/game/themes.json does not exist. */
  themes: Map<Theme, string[]> | undefined;
  /** Images with a camera point, or undefined while there is no image scene file. */
  cameraSpots: number | undefined;
  viewpoints: readonly Viewpoint[];
  viewpointPhotos: ViewpointPhotos;
};

export type Resolved = {
  badge: Badge;
  /** What the rule needs. */
  needed: number;
  /** What can count towards it; undefined when there is no data to count. */
  available: number | undefined;
  unit: string;
  pages: number | undefined;
};

const select = (selector: Selector, facts: Facts): Map<string, string> => {
  // One page per place is enough to show the user why it counts: the first in URL order.
  const first = (urls: Iterable<string>) => [...urls].sort()[0] as string;
  const entries: [string, string][] = facts.places.flatMap((place): [string, string][] => {
    if (selector.by === "kind")
      return selector.kinds.includes(place.kind) ? [[place.id, first(place.pages)]] : [];
    if (selector.by === "maxPages")
      return place.pages.length <= selector.pages ? [[place.id, first(place.pages)]] : [];
    const urls = selector.uses.flatMap((use) => [...(facts.uses.get(use)?.get(place.id) ?? [])]);
    return urls.length > 0 ? [[place.id, first(urls)]] : [];
  });
  return new Map(entries);
};

const pagesIn = (evidence: ReadonlyMap<unknown, Set<string>>): number =>
  new Set([...evidence.values()].flatMap((urls) => [...urls])).size;

/** How much of the data can count towards a rule that has no place list. */
function supply(
  rule: ListedRule,
  { facts, themes, cameraSpots }: Inputs,
): Pick<Resolved, "needed" | "available" | "unit" | "pages"> {
  const of = (needed: number, available: number | undefined, unit: string, pages?: number) => ({
    needed,
    available,
    unit,
    pages,
  });
  const fromEvidence = (
    needed: number,
    evidence: ReadonlyMap<unknown, Set<string>>,
    unit: string,
  ) => of(needed, evidence.size, unit, pagesIn(evidence));
  switch (rule.type) {
    case "places":
      return of(rule.count, facts.places.length, "places", facts.pages.size);
    case "theme": {
      const urls = themes?.get(rule.theme);
      return of(rule.count, urls?.length, "pages", urls?.length);
    }
    case "buttons":
      return of(rule.count, rule.buttonIds.length, "buttons");
    case "answers": {
      if (rule.per === "item") return fromEvidence(rule.count, facts.images, "images");
      const evidence = rule.buttonId === "old-maps" ? facts.maps : facts.nameOrigins;
      return fromEvidence(rule.count, evidence, "places");
    }
    case "centuries": {
      const found = rule.centuries.filter((c) => facts.centuries.has(c));
      const urls = new Set(found.flatMap((c) => [...(facts.centuries.get(c) ?? [])]));
      return of(rule.centuries.length, found.length, "centuries", urls.size);
    }
    case "onThisDay":
      return fromEvidence(rule.days, facts.days, "days");
    case "sources":
      return of(rule.count, facts.pages.size, "pages", facts.pages.size);
    case "streak":
      return of(rule.days, undefined, "days");
    case "gems":
      return of(rule.count, undefined, "gems");
    case "cameraSpot":
      return of(rule.count, cameraSpots, "camera points");
  }
}

/** Returns undefined for a theme badge while there are no theme tags. */
export function resolveBadge(spec: BadgeSpec, inputs: Inputs): Resolved | undefined {
  const ids = {
    id: spec.id,
    titleId: `badges.${spec.id}.title`,
    hintId: `badges.${spec.id}.hint`,
  };
  const decode = Schema.decodeUnknownSync(Badge);

  if ("select" in spec) {
    const sources = select(spec.select, inputs.facts);
    const placeIds = [...sources.keys()];
    return {
      badge: decode({
        ...ids,
        rule: { type: "placesIn", placeIds, count: spec.count },
        sources: Object.fromEntries(sources),
      }),
      needed: spec.count,
      available: placeIds.length,
      unit: "places",
      pages: new Set(sources.values()).size,
    };
  }

  if ("viewpoint" in spec) {
    const viewpoint = inputs.viewpoints.find((v) => v.id === spec.viewpoint);
    if (!viewpoint) throw new Error(`badges:build: no viewpoint ${spec.viewpoint}`);
    const photos = inputs.viewpointPhotos.get(viewpoint.id) ?? [];
    const rule = {
      type: "viewpoint",
      viewpointId: viewpoint.id,
      location: viewpoint.location,
      radiusM: VIEWPOINT_BADGE_RADIUS_M,
    };
    return {
      // With no photo there is nothing to hunt: leave `photos` out so the build fails below.
      badge: decode({ ...ids, rule, ...(photos.length > 0 ? { photos } : {}) }),
      needed: 1,
      available: photos.length,
      unit: "photos",
      pages: new Set(photos.map((p) => p.sourceUrl)).size,
    };
  }

  if ("allViewpoints" in spec) {
    const viewpointIds = inputs.viewpoints.map((v) => v.id);
    return {
      badge: decode({ ...ids, rule: { type: "viewpoints", viewpointIds } }),
      needed: viewpointIds.length,
      available: viewpointIds.length,
      unit: "viewpoints",
      pages: undefined,
    };
  }

  const { rule } = spec;
  if (rule.type === "theme" && !inputs.themes) return undefined;
  const sourceUrls = rule.type === "theme" ? (inputs.themes?.get(rule.theme) ?? []) : undefined;
  return {
    badge: decode({ ...ids, rule, ...(sourceUrls ? { sourceUrls } : {}) }),
    ...supply(rule, inputs),
  };
}
