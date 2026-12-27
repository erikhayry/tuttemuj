/**
 * Name rules for merging people across pages (see people.ts). Plain functions, no I/O.
 *
 * A name is split into given names and a surname (the last word). A given name ending in "." is
 * an abbreviation ("J.", "Aug.") and fits any given name that starts with it.
 */

/** Words that make a "name" a title or a nickname, not a given name ("Fru Ström", "Gumman Lybeck"). */
const TITLES = new Set([
  "fru",
  "herr",
  "hr",
  "fröken",
  "frk",
  "mamsell",
  "madam",
  "änkan",
  "änkefru",
  "gumman",
  "gubben",
  "moster",
  "faster",
  "farbror",
  "morbror",
  "tant",
  "onkel",
  "lektor",
  "kapten",
  "doktor",
  "dr",
  "prof",
  "professor",
  "pastor",
  "kyrkoherde",
  "kaplan",
  "rådman",
  "handlande",
  "konsul",
  "majoren",
  "major",
  "fänrik",
  "löjtnant",
  "överste",
  "biskop",
  "lärarinnan",
  "läraren",
  "skräddare",
  "unga",
  "lilla",
  "gamla",
  "stora",
]);

/** "d.ä.", "d.y.", "jr" and the like: the years tell such people apart, so the key drops them. */
const GENERATION = / (d\. ?ä\.?|d\. ?y\.?|den äldre|den yngre|j:r|jr\.?|sr\.?|junior|senior)$/;

/** Lowercase, one space between words, a space after every "." ("J.A." → "j. a."), no "d.ä.". */
export const normPerson = (name: string): string =>
  name
    .normalize("NFC")
    .toLowerCase()
    .replace(/\.(?=\S)/g, ". ")
    .replace(/[,;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(GENERATION, "");

export type ParsedName = { given: string[]; surname: string };

export const parseName = (key: string): ParsedName => {
  const words = key.split(" ");
  return { given: words.slice(0, -1), surname: words.at(-1) ?? "" };
};

const isAbbr = (word: string): boolean => word.endsWith(".");
const stem = (word: string): string => word.replace(/\.$/, "");

/** "j." fits "johan", "aug." fits "august", and two full names fit only when equal. */
const givenFits = (a: string, b: string): boolean => {
  if (!isAbbr(a) && !isAbbr(b)) return a === b;
  const [x, y] = [stem(a), stem(b)];
  return x.startsWith(y) || y.startsWith(x);
};

/**
 * Strong enough to link on: at least a given name and a surname, and no title word.
 * "Lybeck" or "Fru Ström" could be anyone, so they never merge with anything.
 */
export const isLinkable = (key: string): boolean => {
  const { given, surname } = parseName(key);
  return (
    given.length > 0 &&
    surname.length > 1 &&
    !isAbbr(surname) &&
    given.every((g) => !TITLES.has(stem(g)))
  );
};

/** Has an abbreviated given name ("J. A. Lybeck", "Petter Aug. Lybeck"). */
export const hasInitials = (key: string): boolean => parseName(key).given.some(isAbbr);

/**
 * Could two linkable names be the same person? Same surname, and the given names fit word by word
 * as far as both go: "J. A. Lybeck" fits "Johan Adolf Lybeck" and "Johan Lybeck", not "Josef Lybeck".
 */
export const namesFit = (a: string, b: string): boolean => {
  const [x, y] = [parseName(a), parseName(b)];
  if (x.surname !== y.surname || !x.given.length || !y.given.length) return false;
  const n = Math.min(x.given.length, y.given.length);
  for (let i = 0; i < n; i++)
    if (!givenFits(x.given[i] as string, y.given[i] as string)) return false;
  return true;
};

/**
 * A name with old and new spellings made the same, for comparing only: "Carl Wilhelm Wahlberg" and
 * "Karl Vilhelm Vahlberg" both become "karl vilhelm vahlberg" (w/v, c/k, ck/k, ch/k, th/t, ph/f,
 * q/k, a final f/v as in Gustaf/Gustav). Used with equal birth and death years only (#296).
 */
export const spellingKey = (key: string): string =>
  key
    .replace(/ph/g, "f")
    .replace(/th/g, "t")
    .replace(/ch/g, "k")
    .replace(/ck/g, "k")
    .replace(/c/g, "k")
    .replace(/w/g, "v")
    .replace(/q/g, "k")
    .replace(/f\b/g, "v");

/** Spelled-out names with the same surname must fit; different surnames (maiden names) are fine. */
export const fullNamesClash = (a: string, b: string): boolean =>
  !hasInitials(a) &&
  !hasInitials(b) &&
  isLinkable(a) &&
  isLinkable(b) &&
  parseName(a).surname === parseName(b).surname &&
  !namesFit(a, b);

export type Years = { birth?: number | undefined; death?: number | undefined };

/** Years fit when each is missing on one side or at most one year apart (sources disagree). */
export const yearsFit = (a: Years, b: Years): boolean =>
  (a.birth === undefined || b.birth === undefined || Math.abs(a.birth - b.birth) <= 1) &&
  (a.death === undefined || b.death === undefined || Math.abs(a.death - b.death) <= 1);

/**
 * A merge name may end in "(f. 1838)" or "(d. 1899)" to pick one of several people with that name,
 * or in "(f. 1626, d. 1683)" (#309) to pick the one with both years when another has only one, or
 * in "(utan år)" to pick the mentions without years that no rule could place.
 */
export const parseMergeName = (name: string): { key: string; years: Years; pool?: true } => {
  const undated = name.match(/^(.*?)\s*\(utan år\)\s*$/);
  if (undated) return { key: normPerson(undated[1] as string), years: {}, pool: true };
  const both = name.match(/^(.*?)\s*\(f\.\s*(\d{3,4}),\s*d\.\s*(\d{3,4})\)\s*$/);
  if (both)
    return {
      key: normPerson(both[1] as string),
      years: { birth: Number(both[2]), death: Number(both[3]) },
    };
  const m = name.match(/^(.*?)\s*\((f|d)\.\s*(\d{3,4})\)\s*$/);
  if (!m) return { key: normPerson(name), years: {} };
  const year = Number(m[3]);
  return {
    key: normPerson(m[1] as string),
    years: m[2] === "f" ? { birth: year } : { death: year },
  };
};
