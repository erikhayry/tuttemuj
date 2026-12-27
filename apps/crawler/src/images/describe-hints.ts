/**
 * Tests on one describe candidate that rank the queue or become flags in the output
 * (docs/images-describe.md): does the caption name the camera spot, is it a colourised copy, how old
 * is it, is it a building view, does it have two landmarks to take a bearing on.
 */
import type { ImageClassification } from "@tuttemuj/schema";
import type { DescribeCandidate } from "./describe-candidates.ts";

/**
 * Does the caption say where the photo was taken from? Only the image's own alt text counts, not the
 * page title: titles like "Brev från hembygden" are story names, not camera spots (#208). Only
 * phrases that name a spot: "från X mot Y", "utsikt från", "vy från", "taget/tagen från",
 * "sett/sedd från", or a compass direction ("mot nordost"), which gives the bearing.
 */
const W = "(?![a-zåäö])"; // a word end, so "från" does not match "frånvaro"
const SPOT = new RegExp(
  [
    `(^|[^a-zåäö])från${W}(?! +(år +)?\\d).{2,60}?[^a-zåäö]mot${W}`,
    `(^|[^a-zåäö])(utsikt|vy|vyn|taget|tagen|tagna|sett|sedd|sedda) +från${W}`,
    `(^|[^a-zåäö])mot +(norr|söder|öster|väster|nordost|nordväst|sydost|sydväst)${W}`,
    `(^|[^a-zåäö])(norr|söder|öster|väster|nordost|nordväst|sydost|sydväst)ifrån${W}`,
    `(^|[^a-zåäö])i +riktning +mot${W}`,
  ].join("|"),
  "i",
);
export const namesCameraSpot = (c: Pick<DescribeCandidate, "image">): boolean =>
  SPOT.test(c.image.alt ?? "");

/**
 * Does the caption, page title or file name hint at a colourised copy (#148, #213, #273)?
 * "kolorerad", "färglagd" or "AI" as a word, or a file name ending in "c" (BRUMMELBc.jpg,
 * kv57ext1c.png): the site's AI-colourised copies are often named that way. Only a hint, and the
 * file name one is weak (plenty of names just end in c): Claude still decides `colourised` by looking.
 */
const COLOUR = /kolorer|färglag/i;
const AI = /(^|[^A-Za-zÅÄÖåäö])AI($|[^A-Za-zÅÄÖåäö])/; // capitals only, so not part of a word
const C_SUFFIX = /[A-Za-z0-9]c\.(jpe?g|png|gif)$/;
export const hintsColourisedByWords = (c: Pick<DescribeCandidate, "image" | "page">): boolean =>
  [c.image.alt ?? "", c.page.title].some((t) => COLOUR.test(t) || AI.test(t));
/** Only the weak file-name hint (#319): `radhusgall02_1c` and `franalvenc` are real colour photos. */
export const hintsColourisedByName = (url: string): boolean => C_SUFFIX.test(new URL(url).pathname);
export const hintsColourised = (c: Pick<DescribeCandidate, "image" | "page">): boolean =>
  hintsColourisedByWords(c) || hintsColourisedByName(c.image.url);

/**
 * Is the photo old (before 1950)? The page's year for the image, or else a year in the caption
 * ("1920-talet", "år 1935"). Photo gems need old photos with camera points (#203, #208).
 */
const OLD_YEAR = /(^|[^0-9])(18[0-9]{2}|19[0-4][0-9])($|[^0-9])/;
export const isOldPhoto = (c: Pick<DescribeCandidate, "image" | "fact">): boolean =>
  c.fact?.year !== undefined ? c.fact.year < 1950 : OLD_YEAR.test(c.image.alt ?? "");

/** The photo's year: the page's year for the image, or else the first year in the caption. */
const YEAR = /(^|[^0-9])(1[89][0-9]{2}|20[0-2][0-9])($|[^0-9])/;
export const photoYear = (c: Pick<DescribeCandidate, "image" | "fact">): number | undefined => {
  if (c.fact?.year !== undefined) return c.fact.year;
  const m = YEAR.exec(c.image.alt ?? "");
  return m ? Number(m[2]) : undefined;
};

/**
 * Does Jev see a building or street view rather than people (#215)? `buildingVisible` > 0.7 and
 * `peopleSubject` < 0.5: these are the images a camera point can be worked out for.
 */
export const isBuildingView = (c: ImageClassification | undefined): boolean =>
  // `in` narrows the union: failed classifications have no scores.
  c !== undefined && "buildingVisible" in c && c.buildingVisible > 0.7 && c.peopleSubject < 0.5;

/**
 * Tall landmarks you can take a bearing on from far away (#217): church, bell tower, water tower,
 * Normen, Storbron and the power station. Gazetteer names, not page words.
 */
const TALL =
  /^(kyrkan|sankta birgitta kyrkan|klockstapeln|vattentornet|nykarleby vattentorn|normen|storbron|kraftverket|nykarleby kraftverk)$/;
export const hasTwoLandmarkFix = (c: Pick<DescribeCandidate, "located">): boolean => {
  // Two page names can resolve to the same gazetteer place: count distinct places.
  const names = new Set(c.located.map((p) => p.gazetteer ?? p.name));
  return names.size > 1 && [...names].some((n) => TALL.test(n));
};
