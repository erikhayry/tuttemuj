// Check 2: years out of range, and event years the page itself never states. Flag only: a wrong
// year is never replaced from memory (CLAUDE.md), so the owner decides.
import type { AuditFinding, PageExtraction } from "@tuttemuj/schema";
import type { AuditData } from "./load.ts";

export const MIN_YEAR = 1300;

/** Every year on a page, with a label saying where it sits. */
function* pageYears(page: PageExtraction): Generator<[string, number | undefined]> {
  for (const e of page.events) {
    yield [`event "${e.title}"`, e.date?.year];
    yield [`event "${e.title}" (end)`, e.date?.endYear];
  }
  for (const p of page.people) {
    yield [`${p.name} born`, p.birthYear];
    yield [`${p.name} died`, p.deathYear];
  }
  for (const p of page.places) {
    yield [`${p.name} built`, p.built?.year];
    yield [`${p.name} demolished`, p.demolished?.year];
    for (const u of p.uses ?? []) {
      yield [`${p.name} as ${u.use}`, u.startYear];
      yield [`${p.name} as ${u.use} (end)`, u.endYear];
    }
  }
  for (const r of page.relations ?? []) {
    yield [`${r.person} ${r.relation} ${r.place}`, r.startYear];
    yield [`${r.person} ${r.relation} ${r.place} (end)`, r.endYear];
  }
  for (const i of page.images ?? []) yield [`image ${i.image}`, i.year];
}

/**
 * `pageText` gives a page's plain text from the local cache, or undefined when it is not cached
 * (always in CI). The text is only searched for the year, never stored or printed.
 */
export function checkDates(
  data: AuditData,
  pageText: (url: string) => string | undefined,
): AuditFinding[] {
  const maxYear = new Date().getFullYear();
  const findings: AuditFinding[] = [];
  for (const { file, page } of data.pages) {
    for (const [label, year] of pageYears(page)) {
      if (year === undefined || (year >= MIN_YEAR && year <= maxYear)) continue;
      findings.push({
        check: "dates",
        severity: "warning",
        kind: "out-of-range",
        detail: `${label}: ${year}`,
        where: file,
      });
    }
    const html = pageText(page.sourceUrl);
    if (html === undefined) continue;
    const text = spaced(html);
    for (const e of page.events) {
      const year = e.date?.year;
      if (year === undefined || statesYear(html, year)) continue;
      // `date.text` is the date as the page writes it ("19 1/3 10"): found on the page, it counts.
      const written = e.date?.text;
      if (written && /\d/.test(written) && text.includes(spaced(written))) continue;
      findings.push({
        check: "dates",
        severity: "warning",
        kind: "year-not-on-page",
        detail: `event "${e.title}": ${year}`,
        where: file,
      });
    }
  }
  for (const p of data.people) {
    for (const year of [p.birthYear, p.deathYear]) {
      if (year === undefined || (year >= MIN_YEAR && year <= maxYear)) continue;
      findings.push({
        check: "dates",
        severity: "warning",
        kind: "out-of-range",
        detail: `${p.name}: ${year}`,
        where: "entities/people.json",
      });
    }
  }
  return findings;
}

/** Tags and `&nbsp;` as plain spaces, runs of spaces as one, so "18 13/IX 08" is found however it is laid out. */
const spaced = (s: string) => s.replace(/<[^>]*>|&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ");

/**
 * Does the page state this year? As digits ("1873", "1870-talet"), or a decade or century the
 * year starts ("70-talet" for 1870, "1800-talet"), or as a two-digit year after an apostrophe ("'73").
 */
export function statesYear(text: string, year: number): boolean {
  const y = String(year);
  if (new RegExp(`(?<!\\d)${y}(?!\\d)`).test(text)) return true;
  const short = y.slice(2);
  if (year % 10 === 0 && new RegExp(`(?<!\\d)${short}-tal`).test(text)) return true;
  return new RegExp(`['’]${short}(?!\\d)`).test(text);
}
