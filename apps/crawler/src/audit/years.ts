// Does a page state a year? The ways the site writes years, so `data:audit` only flags event
// years that really are missing from the page (#300). Plain functions, no Effect needed.

/** Swedish decade words, "tjugotalet" … "nittiotalet" (also dialect "nittitali"), by decade digit. */
const DECADE_WORDS: Record<string, string> = {
  "2": "tjugo",
  "3": "trettio",
  "4": "fyrtio",
  "5": "femtio",
  "6": "sextio",
  "7": "sjuttio",
  "8": "åttio",
  "9": "nitti",
};

/** The page as plain text: tags out, entities (`&auml;`, `&#8211;`) decoded, spaces collapsed. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|\u00a0/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name] ?? m)
    .replace(/\s+/g, " ");
}

const ENTITIES: Record<string, string> = {
  auml: "ä",
  Auml: "Ä",
  aring: "å",
  Aring: "Å",
  ouml: "ö",
  Ouml: "Ö",
  eacute: "é",
  uuml: "ü",
  amp: "&",
  quot: '"',
  ndash: "–",
  mdash: "—",
  rdquo: "”",
  ldquo: "“",
  rsquo: "’",
  lsquo: "‘",
};

/**
 * Does the page state this year? `html` is the raw page (attributes count: captions sit in `alt`),
 * `text` is `plainText(html)`. Accepted forms:
 * - digits, also split by a tag or a space ("19<span>68", "190 0") or with a letter l for 1 ("l714")
 * - a decade or century the year starts ("1870-talet", "70-talet", "sjuttiotalet" for 1870)
 * - when the event's date is approximate (`circa` or a span): a decade the year lies in
 *   ("1830-talet" for circa 1835). An exact 1959 is not "stated" by "50-talet" somewhere on the page.
 * - a two-digit year ("'73", "-34", "18.7.34", "22/11-03", "1977–78")
 */
export function statesYear(html: string, text: string, year: number, approx = false): boolean {
  const y = String(year);
  const short = y.slice(2);
  const decade = y.slice(0, 3);
  const inDecade = approx || year % 10 === 0;
  const loose = y.split("").join("\\s*");
  const digits = new RegExp(`(?<!\\d)${loose}(?!\\d)`);
  // Raw HTML keeps `alt` captions; without tags, "19<span>68" joins up.
  if (digits.test(html) || digits.test(html.replace(/<[^>]*>/g, ""))) return true;
  if (new RegExp(`(?<![\\dA-Za-z])l${y.slice(1)}(?!\\d)`).test(text)) return true;
  const hay = text.toLowerCase();
  if (inDecade && new RegExp(`(?<!\\d)(${decade}0|${short[0]}0)\\s?-\\s?tal`).test(hay))
    return true;
  if (year % 100 === 0 && new RegExp(`(?<!\\d)${y}\\s?-\\s?tal`).test(hay)) return true;
  const word = DECADE_WORDS[short[0] ?? ""];
  if (inDecade && year >= 1800 && word && new RegExp(`${word}\\s?(o\\s?)?tal`).test(hay))
    return true;
  return new RegExp(
    `(?:['’]|(?<!\\d)-|\\d{1,2}[./]\\d{1,2}[./-]|${y.slice(0, 2)}\\d\\d\\s?[-–—\\u0096\\u0097]\\s?)${short}(?!\\d)`,
  ).test(text);
}
