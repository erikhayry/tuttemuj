// Check 4: people the people build kept apart but that may be one person: same surname, given names
// that fit each other ("J. A." fits "Johan Adolf"), and life years that overlap. Listed only: a merge
// needs page evidence and goes into data/sources/person-merges.json by hand; a pair found to be two
// people goes into data/sources/person-not-same.json.
import type { AuditFinding, PersonEntity } from "@tuttemuj/schema";
import type { AuditData } from "./load.ts";

/** How long a life is assumed to be when only one end is known. */
const LIFE = 100;

const tokens = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFC")
    .split(/[\s.]+/)
    .filter(Boolean);

/** "j" fits "johan", "johan" fits "johan", "johan" does not fit "jakob". */
const fits = (a: string, b: string) =>
  a === b || (a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b));

/** "J. A." fits "Johan Adolf"; "Johan" fits "Johan Adolf" too (a name left out at the end). */
const givenNamesFit = (a: string[], b: string[]) => {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length > 0 && short.every((t, i) => fits(t, long[i] ?? ""));
};

/** One year stated the same on both. With names that differ in length, this is required too. */
const shareAYear = (a: PersonEntity, b: PersonEntity) =>
  (a.birthYear !== undefined && a.birthYear === b.birthYear) ||
  (a.deathYear !== undefined && a.deathYear === b.deathYear);

/** "Fabian Michael" and "Fabian Mikael" with the same birth and death year: a spelling variant. */
const sameLife = (a: PersonEntity, b: PersonEntity) =>
  a.birthYear !== undefined &&
  a.deathYear !== undefined &&
  a.birthYear === b.birthYear &&
  a.deathYear === b.deathYear;

const span = (p: PersonEntity): [number, number] | undefined => {
  if (p.birthYear === undefined && p.deathYear === undefined) return undefined;
  return [p.birthYear ?? (p.deathYear ?? 0) - LIFE, p.deathYear ?? (p.birthYear ?? 0) + LIFE];
};

const years = (p: PersonEntity) => `${p.birthYear ?? "?"}–${p.deathYear ?? "?"}`;

export function checkPeople(data: AuditData): AuditFinding[] {
  // Pairs already decided: the build's review list, plus pairs checked by hand and found to be two
  // people (data/sources/person-not-same.json). Both orders go in, so the lookup ignores order.
  const reviewed = new Set([
    ...data.peopleReview.flatMap((r) => r.ids.flatMap((a) => r.ids.map((b) => `${a}|${b}`))),
    ...data.personNotSame.flatMap(({ ids: [a, b] }) => [`${a}|${b}`, `${b}|${a}`]),
  ]);
  const findings: AuditFinding[] = [];
  // An id that is gone (renamed or merged) makes the entry useless: say so, so it gets fixed.
  const ids = new Set(data.people.map((p) => p.id));
  for (const { ids: pair } of data.personNotSame)
    for (const id of pair.filter((x) => !ids.has(x)))
      findings.push({
        check: "people",
        severity: "warning",
        kind: "not-same-unknown-id",
        detail: `${id} (in ${pair.join(" ~ ")}) is not in entities/people.json`,
        where: "sources/person-not-same.json",
      });
  const bySurname = new Map<string, PersonEntity[]>();
  for (const p of data.people) {
    const t = tokens(p.name);
    // A lone name ("Matts") has no surname to compare.
    if (t.length < 2 || !span(p)) continue;
    const surname = t[t.length - 1] ?? "";
    bySurname.set(surname, [...(bySurname.get(surname) ?? []), p]);
  }
  for (const group of bySurname.values())
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const [a, b] = [group[i], group[j]];
        if (!a || !b || reviewed.has(`${a.id}|${b.id}`)) continue;
        const [ga, gb] = [tokens(a.name).slice(0, -1), tokens(b.name).slice(0, -1)];
        const fit = givenNamesFit(ga, gb);
        const variant = sameLife(a, b) && fits(ga[0] ?? "", gb[0] ?? "");
        if (!variant && (!fit || (ga.length !== gb.length && !shareAYear(a, b)))) continue;
        const [sa, sb] = [span(a), span(b)];
        if (!sa || !sb || sa[0] > sb[1] || sb[0] > sa[1]) continue;
        // Both years stated and different on both ends: two people with one name, not a duplicate.
        if (a.birthYear !== undefined && b.birthYear !== undefined && a.birthYear !== b.birthYear)
          continue;
        if (a.deathYear !== undefined && b.deathYear !== undefined && a.deathYear !== b.deathYear)
          continue;
        findings.push({
          check: "people",
          severity: "warning",
          kind: "maybe-same-person",
          detail: `${a.name} (${years(a)}, ${a.id}) ~ ${b.name} (${years(b)}, ${b.id})`,
          where: "entities/people.json",
        });
      }
  return findings;
}
