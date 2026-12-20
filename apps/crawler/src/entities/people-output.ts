import type { PersonEntity, PersonReview } from "@tuttemuj/schema";
import type { Node } from "./people.ts";
import { hasInitials, isLinkable, namesFit, normPerson } from "./person-names.ts";
import { slugify } from "./places.ts";

const bySv = (a: string, b: string): number => a.localeCompare(b, "sv");

/** Turn merged groups into entities with stable ids, then list initials that fit other people. */
export function buildEntities(
  nodes: Node[],
  find: (i: number) => number,
  nodesByKey: Map<string, number[]>,
) {
  const groups = new Map<number, Node[]>();
  nodes.forEach((n, i) => {
    groups.set(find(i), [...(groups.get(find(i)) ?? []), n]);
  });

  type Draft = Omit<PersonEntity, "id"> & { root: number };
  const drafts: Draft[] = [];
  for (const [root, group] of groups) {
    const mentions = group.flatMap((n) => n.mentions);
    // Canonical name: the most used spelled-out name, as most often written.
    const count = new Map<string, number>();
    for (const m of mentions) count.set(m.name.trim(), (count.get(m.name.trim()) ?? 0) + 1);
    const ranked = [...count].sort(
      (a, b) =>
        Number(hasInitials(normPerson(a[0]))) - Number(hasInitials(normPerson(b[0]))) ||
        b[1] - a[1] ||
        bySv(a[0], b[0]),
    );
    const name = ranked[0]?.[0] as string;
    const seen = new Set([normPerson(name)]);
    const aliases: string[] = [];
    for (const a of [...ranked.map((r) => r[0]), ...mentions.flatMap((m) => m.alternateNames)]) {
      const k = normPerson(a);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      aliases.push(a.trim());
    }
    const mode = (xs: (number | undefined)[]) => {
      const c = new Map<number, number>();
      for (const x of xs) if (x !== undefined) c.set(x, (c.get(x) ?? 0) + 1);
      return [...c].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
    };
    const birthYear = mode(mentions.map((m) => m.birthYear));
    const deathYear = mode(mentions.map((m) => m.deathYear));
    const roles = [
      ...new Map(mentions.flatMap((m) => m.roles).map((r) => [r.toLowerCase(), r])).values(),
    ];
    drafts.push({
      name,
      aliases: aliases.sort(bySv),
      ...(birthYear !== undefined ? { birthYear } : {}),
      ...(deathYear !== undefined ? { deathYear } : {}),
      roles: roles.sort(bySv),
      pages: [...new Set(mentions.map((m) => m.url))].sort(),
      root,
    });
  }

  // Ids: the name's slug, then its years when one name is several people, then a number.
  drafts.sort(
    (a, b) =>
      bySv(a.name, b.name) || (a.birthYear ?? a.deathYear ?? 0) - (b.birthYear ?? b.deathYear ?? 0),
  );
  const used = new Set<string>();
  const idOf = new Map<number, string>();
  const entities: PersonEntity[] = drafts.map(({ root, ...d }) => {
    const base = slugify(d.name) || "person";
    let id = base;
    const year = d.birthYear ?? d.deathYear;
    if (used.has(id) && year !== undefined) id = `${base}-${year}`;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    idOf.set(root, id);
    return { id, ...d };
  });

  const review: PersonReview[] = [];
  for (const [key, idx] of nodesByKey) {
    const ids = [...new Set(idx.map((i) => idOf.get(find(i)) as string))];
    if (ids.length > 1)
      review.push({
        reason: "same-name-different-years",
        ids,
        detail: `"${key}" is used for ${ids.length} people with different years`,
      });
  }
  const linkable = [...nodesByKey.keys()].filter(isLinkable);
  const spelled = linkable.filter((k) => !hasInitials(k));
  const keysOf = new Map<string, string[]>();
  for (const [key, idx] of nodesByKey)
    for (const i of idx)
      keysOf.set(idOf.get(find(i)) as string, [
        ...(keysOf.get(idOf.get(find(i)) as string) ?? []),
        key,
      ]);
  for (const key of linkable.filter(hasInitials)) {
    const own = new Set((nodesByKey.get(key) ?? []).map((i) => idOf.get(find(i))));
    // Already merged with a spelled-out name that fits: nothing left to decide.
    if (
      [...own].some((id) =>
        (keysOf.get(id as string) ?? []).some((k) => !hasInitials(k) && namesFit(key, k)),
      )
    )
      continue;
    const fit = spelled
      .filter((k) => namesFit(key, k))
      .flatMap((k) => (nodesByKey.get(k) ?? []).map((i) => idOf.get(find(i)) as string))
      .filter((id) => !own.has(id));
    const ids = [...new Set(fit)];
    if (ids.length)
      review.push({
        reason: "initials-match",
        ids: [...own, ...ids.slice(0, 8)] as string[],
        detail: `"${key}" fits ${ids.length} spelled-out name(s)`,
      });
  }
  return { entities, review };
}
