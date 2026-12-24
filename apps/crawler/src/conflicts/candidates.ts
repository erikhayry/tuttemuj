/**
 * Find groups of events that pages may tell with different dates (#154, #168). Pure functions:
 * the CLI reads the files and passes rows in. The output is a list of leads for a person to review.
 */
import type { ConflictField, EventConflictCandidate } from "@tuttemuj/schema";
import { SPANNING_TYPES, type Stage } from "./classify.ts";

/** One dated event on one page (the page group's primary URL), for one subject. */
export type EventRow = {
  page: string;
  title: string;
  type: string;
  stage: Stage;
  subject: string;
  year: number;
  month?: number;
  day?: number;
};

/** A span stated by a page ("1925–26"): used only to recognise stages. */
export type SpanRow = { type: string; subject: string; year: number; endYear: number };

type Cluster = { type: string; subjects: Set<string>; rows: EventRow[] };
type Flag = { field: ConflictField; stage: boolean };

const pagesOf = (rows: EventRow[]) => new Set(rows.map((r) => r.page));

/** Split a group's rows (sorted by year) into runs where every year is within 1 of the first. */
function clusterByYear(rows: EventRow[]): EventRow[][] {
  const out: EventRow[][] = [];
  for (const row of [...rows].sort((a, b) => a.year - b.year)) {
    const last = out.at(-1);
    if (last && row.year - (last[0] as EventRow).year <= 1) last.push(row);
    else out.push([row]);
  }
  return out;
}

/** The most common value, by number of pages. */
function mode<T>(rows: EventRow[], key: (r: EventRow) => T): T {
  const count = new Map<T, Set<string>>();
  for (const r of rows) count.set(key(r), (count.get(key(r)) ?? new Set()).add(r.page));
  return [...count].sort((a, b) => b[1].size - a[1].size)[0]?.[0] as T;
}

/** Do two or more pages give different values? Only rows that state the field count. */
function differs(rows: EventRow[], key: (r: EventRow) => number | undefined): boolean {
  const byValue = new Map<number, Set<string>>();
  for (const r of rows) {
    const v = key(r);
    if (v !== undefined) byValue.set(v, (byValue.get(v) ?? new Set()).add(r.page));
  }
  if (byValue.size < 2) return false;
  // Two values from one page only (e.g. "natten mellan 12 och 13") is not a disagreement.
  return new Set([...byValue.values()].flatMap((s) => [...s])).size >= 2;
}

/**
 * Build-stage rule: years one apart are one event in stages, not a conflict, when the earlier
 * year's pages all say "started" or the later year's all say "finished" (kraftverket: bygget
 * börjar 1983, byggs 1984), or a page states a span covering both ("1925–26").
 */
function isStage(c: Cluster, spans: SpanRow[]): boolean {
  const years = [...new Set(c.rows.map((r) => r.year))].sort();
  const [first, second] = years as [number, number];
  if (years.length !== 2 || second - first !== 1) return false;
  const all = (y: number, stage: Stage) =>
    c.rows.filter((r) => r.year === y).every((r) => r.stage === stage);
  if (all(first, "start") || all(second, "finish")) return true;
  if (!SPANNING_TYPES.has(c.type)) return false;
  return spans.some(
    (s) => s.type === c.type && c.subjects.has(s.subject) && s.year <= first && s.endYear >= second,
  );
}

function flag(c: Cluster, spans: SpanRow[]): Flag | undefined {
  if (differs(c.rows, (r) => r.year)) return { field: "year", stage: isStage(c, spans) };
  const year = mode(c.rows, (r) => r.year);
  const inYear = c.rows.filter((r) => r.year === year);
  if (differs(inYear, (r) => r.month)) return { field: "month", stage: false };
  const month = mode(
    inYear.filter((r) => r.month !== undefined),
    (r) => r.month,
  );
  const inMonth = inYear.filter((r) => r.month === month);
  if (differs(inMonth, (r) => r.day)) return { field: "day", stage: false };
  return undefined;
}

/**
 * Merge flagged clusters of one type and about the same year that share at least half the pages
 * of the smaller one (the 1858 fire shows up under the church, the square, the town hall…).
 */
function merge(clusters: Cluster[]): Cluster[] {
  const out: Cluster[] = [];
  for (const c of [...clusters].sort((a, b) => pagesOf(b.rows).size - pagesOf(a.rows).size)) {
    const pages = pagesOf(c.rows);
    const year = mode(c.rows, (r) => r.year);
    const into = out.find((o) => {
      if (o.type !== c.type || Math.abs(mode(o.rows, (r) => r.year) - year) > 1) return false;
      const shared = [...pagesOf(o.rows)].filter((p) => pages.has(p)).length;
      return shared * 2 >= Math.min(pages.size, pagesOf(o.rows).size);
    });
    if (!into) out.push({ ...c, subjects: new Set(c.subjects), rows: [...c.rows] });
    else {
      for (const s of c.subjects) into.subjects.add(s);
      const seen = new Set(into.rows.map((r) => `${r.page}|${r.title}|${r.year}`));
      into.rows.push(...c.rows.filter((r) => !seen.has(`${r.page}|${r.title}|${r.year}`)));
    }
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (r: EventRow) =>
  [r.year, r.month && pad(r.month), r.month && r.day && pad(r.day)].filter(Boolean).join("-");

function toCandidate(c: Cluster, field: ConflictField, rank: number): EventConflictCandidate {
  const byDate = new Map<string, { titles: Set<string>; urls: Set<string> }>();
  for (const r of c.rows) {
    const v = byDate.get(dateKey(r)) ?? { titles: new Set(), urls: new Set() };
    byDate.set(dateKey(r), { titles: v.titles.add(r.title), urls: v.urls.add(r.page) });
  }
  return {
    rank,
    type: c.type,
    subjects: [...c.subjects].sort(),
    field,
    pages: pagesOf(c.rows).size,
    versions: [...byDate]
      .sort((a, b) => b[1].urls.size - a[1].urls.size)
      .map(([date, v]) => ({
        date,
        titles: [...v.titles].slice(0, 3),
        sourceUrls: [...v.urls].sort(),
      })),
  };
}

export function findCandidates(rows: EventRow[], spans: SpanRow[]) {
  const groups = new Map<string, EventRow[]>();
  for (const r of rows) {
    const key = `${r.type}|${r.subject}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const clusters: Cluster[] = [];
  for (const [key, group] of groups) {
    const [type, subject] = key.split("|") as [string, string];
    for (const run of clusterByYear(group))
      if (pagesOf(run).size >= 2) clusters.push({ type, subjects: new Set([subject]), rows: run });
  }
  const flagged = clusters.filter((c) => flag(c, spans) !== undefined);
  const stageGroups: EventConflictCandidate[] = [];
  const candidates: EventConflictCandidate[] = [];
  for (const c of merge(flagged)) {
    const f = flag(c, spans);
    if (!f) continue;
    (f.stage ? stageGroups : candidates).push(toCandidate(c, f.field, 0));
  }
  const ranked = (list: EventConflictCandidate[]) =>
    list.sort((a, b) => b.pages - a.pages).map((c, i) => ({ ...c, rank: i + 1 }));
  return { candidates: ranked(candidates), stageGroups: ranked(stageGroups) };
}
