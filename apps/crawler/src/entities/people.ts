import type { PageExtraction, PersonMerge } from "@tuttemuj/schema";
import { buildEntities } from "./people-output.ts";
import {
  fullNamesClash,
  isLinkable,
  namesFit,
  normPerson,
  parseMergeName,
  spellingKey,
  type Years,
  yearsFit,
} from "./person-names.ts";

type Page = Pick<PageExtraction, "sourceUrl" | "people">;
export type Mention = PageExtraction["people"][number] & { url: string; key: string };

/**
 * One name with one set of years: the unit that gets merged. `pool` marks the undated mentions of
 * a name that several dated people share: they could be any of them, so a pool never merges.
 */
export type Node = { key: string; years: Years; mentions: Mention[]; pool?: true };

const _bySv = (a: string, b: string): number => a.localeCompare(b, "sv");
const yearsOf = (m: Mention): Years => ({ birth: m.birthYear, death: m.deathYear });
const hasYears = (y: Years): boolean => y.birth !== undefined || y.death !== undefined;
const joinYears = (a: Years, b: Years): Years => ({
  birth: a.birth ?? b.birth,
  death: a.death ?? b.death,
});

/** Split one name's mentions by years. Undated mentions join the only dated person, if there is one. */
function splitByYears(key: string, mentions: Mention[]): Node[] {
  const dated: Node[] = [];
  for (const m of mentions.filter((x) => hasYears(yearsOf(x)))) {
    const node = dated.find((n) => yearsFit(n.years, yearsOf(m)));
    if (node) {
      node.mentions.push(m);
      node.years = joinYears(node.years, yearsOf(m));
    } else dated.push({ key, years: yearsOf(m), mentions: [m] });
  }
  const undated = mentions.filter((x) => !hasYears(yearsOf(x)));
  if (!undated.length) return dated;
  if (dated.length === 1) {
    dated[0]?.mentions.push(...undated);
    return dated;
  }
  return [...dated, { key, years: {}, mentions: undated, pool: true }];
}

/**
 * Merge page mentions of people into canonical people, like `resolvePlaces`.
 *
 * Merges only on evidence: the same name (split when the years differ), a page that gives one
 * name as another's alternate name, or a hand-confirmed entry in `merges`. A merge never joins
 * people whose years differ or whose spelled-out names clash ("Johan" vs "Josef Lybeck"), so
 * "J. Lybeck" cannot chain two people together. Names with initials that fit a spelled-out name
 * are reported in `review`, not merged.
 */
export function resolvePeople(pages: Page[], merges: readonly PersonMerge[] = []) {
  const byKey = new Map<string, Mention[]>();
  for (const page of pages)
    for (const p of page.people) {
      const key = normPerson(p.name);
      if (key) byKey.set(key, [...(byKey.get(key) ?? []), { ...p, url: page.sourceUrl, key }]);
    }
  const nodes: Node[] = [...byKey].flatMap(([key, ms]) => splitByYears(key, ms));
  const nodesByKey = new Map<string, number[]>();
  nodes.forEach((n, i) => {
    nodesByKey.set(n.key, [...(nodesByKey.get(n.key) ?? []), i]);
  });

  // Union-find over nodes. Each root keeps its group's names and years, so a merge can be refused.
  const parent = nodes.map((_, i) => i);
  const keys = nodes.map((n) => new Set([n.key]));
  const years = nodes.map((n) => n.years);
  const find = (i: number): number => {
    if (parent[i] === i) return i;
    const root = find(parent[i] as number);
    parent[i] = root; // path compression: the next lookup is one step
    return root;
  };
  // `pair` is two names a page itself says are the same person: they may clash, others may not.
  // Spelling variants ("Carl"/"Karl") never clash.
  const fits = (a: number, b: number, pair: string[]): boolean =>
    yearsFit(years[a] as Years, years[b] as Years) &&
    [...(keys[a] as Set<string>)].every((x) =>
      [...(keys[b] as Set<string>)].every(
        (y) =>
          (pair.includes(x) && pair.includes(y)) || !fullNamesClash(spellingKey(x), spellingKey(y)),
      ),
    );
  const union = (i: number, j: number, force = false): boolean => {
    const [a, b] = [find(i), find(j)].sort((x, y) => x - y) as [number, number];
    if (a === b) return true;
    if (!force && !fits(a, b, [nodes[i]?.key as string, nodes[j]?.key as string])) return false;
    parent[b] = a;
    for (const k of keys[b] as Set<string>) keys[a]?.add(k);
    years[a] = joinYears(years[a] as Years, years[b] as Years);
    return true;
  };

  // A page that lists "J. A. Lybeck" as an alternate name of "Johan Adolf Lybeck" links the two.
  nodes.forEach((node, i) => {
    if (!isLinkable(node.key) || node.pool) return;
    for (const m of node.mentions)
      for (const alt of m.alternateNames.map(normPerson)) {
        if (alt === node.key || !isLinkable(alt)) continue;
        const hits = (nodesByKey.get(alt) ?? []).filter(
          (j) => !nodes[j]?.pool && yearsFit(node.years, nodes[j]?.years ?? {}),
        );
        if (hits.length === 1) union(i, hits[0] as number);
      }
  });

  // Same surname, fitting given names and the same birth and death years: "Petter Lybeck
  // 1801–1836" is "Petter Abraham Lybeck 1801–1836". Old and new spellings count as the same
  // ("Carl Wilhelm" is "Karl Vilhelm"), since the years already pin the person down (#296).
  const lives = new Map<string, number[]>();
  const spelled = (i: number) => spellingKey(nodes[i]?.key as string);
  nodes.forEach((n, i) => {
    if (!isLinkable(n.key) || n.years.birth === undefined || n.years.death === undefined) return;
    const life = `${spelled(i).split(" ").at(-1)}|${n.years.birth}|${n.years.death}`;
    lives.set(life, [...(lives.get(life) ?? []), i]);
  });
  for (const idx of lives.values())
    for (const [x, i] of idx.entries())
      for (const j of idx.slice(x + 1)) if (namesFit(spelled(i), spelled(j))) union(i, j);

  for (const merge of merges) {
    const idx = merge.names.map((name) => {
      const { key, years: y, pool } = parseMergeName(name);
      // Each year the merge name gives must be on the node too: "(f. 1626, d. 1683)" skips a
      // node with only 1626 (#309). With one year given, that is the old `hasYears` test.
      const has = (n: Years) =>
        y.birth !== undefined && y.death !== undefined
          ? n.birth !== undefined && n.death !== undefined
          : hasYears(n);
      const hits = (nodesByKey.get(key) ?? []).filter((j) =>
        pool
          ? nodes[j]?.pool
          : !hasYears(y) || (has(nodes[j]?.years ?? {}) && yearsFit(nodes[j]?.years ?? {}, y)),
      );
      if (hits.length !== 1)
        throw new Error(
          `person-merges: "${name}" matches ${hits.length} people; add "(f. YEAR)", "(d. YEAR)" or "(utan år)"`,
        );
      return hits[0] as number;
    });
    for (const j of idx.slice(1)) union(idx[0] as number, j, true);
  }

  return buildEntities(nodes, find, nodesByKey);
}
