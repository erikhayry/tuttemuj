// Check 2: years out of range, and event years the page itself never states. Flag only: a wrong
// year is never replaced from memory (CLAUDE.md), so the owner decides.
import type { AuditFinding, PageExtraction } from "@tuttemuj/schema";
import type { AuditData } from "./load.ts";
import { plainText, statesYear } from "./years.ts";

/** Births, deaths, buildings and images before this year are typos. */
export const MIN_YEAR = 1300;
/** Events may be older: the site states graves from about 100 AD and land rising in the 1000s (#300). */
export const MIN_EVENT_YEAR = 1;

/** Every year on a page, with a label saying where it sits. */
function* pageYears(page: PageExtraction): Generator<[string, number | undefined, number]> {
  for (const e of page.events) {
    yield [`event "${e.title}"`, e.date?.year, MIN_EVENT_YEAR];
    yield [`event "${e.title}" (end)`, e.date?.endYear, MIN_EVENT_YEAR];
  }
  for (const p of page.people) {
    yield [`${p.name} born`, p.birthYear, MIN_YEAR];
    yield [`${p.name} died`, p.deathYear, MIN_YEAR];
  }
  for (const p of page.places) {
    yield [`${p.name} built`, p.built?.year, MIN_YEAR];
    yield [`${p.name} demolished`, p.demolished?.year, MIN_YEAR];
    for (const u of p.uses ?? []) {
      yield [`${p.name} as ${u.use}`, u.startYear, MIN_YEAR];
      yield [`${p.name} as ${u.use} (end)`, u.endYear, MIN_YEAR];
    }
  }
  for (const r of page.relations ?? []) {
    yield [`${r.person} ${r.relation} ${r.place}`, r.startYear, MIN_YEAR];
    yield [`${r.person} ${r.relation} ${r.place} (end)`, r.endYear, MIN_YEAR];
  }
  for (const i of page.images ?? []) yield [`image ${i.image}`, i.year, MIN_YEAR];
}

/** A circa date or a span ("på sextiotalet" as 1960–1969): any year in a stated decade fits it. */
const approx = (d: { readonly circa?: boolean; readonly endYear?: number } | undefined) =>
  d?.circa === true || d?.endYear !== undefined;

/**
 * `pageText` gives a page's HTML from the local cache, or undefined when it is not cached
 * (always in CI). The text is only searched for the year, never stored or printed.
 */
export function checkDates(
  data: AuditData,
  pageText: (url: string) => string | undefined,
): AuditFinding[] {
  const maxYear = new Date().getFullYear();
  const findings: AuditFinding[] = [];
  // Years a person checked and found derivable from the page alone.
  const reviewed = new Set(data.dateReviews.map((r) => `${r.sourceUrl}|${r.event}|${r.year}`));
  for (const { file, page } of data.pages) {
    for (const [label, year, min] of pageYears(page)) {
      if (year === undefined || (year >= min && year <= maxYear)) continue;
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
    const text = plainText(html);
    for (const e of page.events) {
      const year = e.date?.year;
      if (year === undefined || statesYear(html, text, year, approx(e.date))) continue;
      if (reviewed.has(`${page.sourceUrl}|${e.title}|${year}`)) continue;
      // `date.text` is the date as the page writes it ("19 1/3 10"): found on the page, it counts if
      // it holds the year's last two digits ("den 5 december" alone does not state a year).
      const written = e.date?.text;
      const short = new RegExp(`(?<!\\d)${String(year).slice(2)}(?!\\d)`);
      if (written && short.test(written) && text.includes(plainText(written))) continue;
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
