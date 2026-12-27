import type { DescribeCandidate } from "./describe-candidates.ts";

/** A run of `/images-describe` is at most 10 images: each window of 10 is mixed. */
const RUN = 10;
/** How far down the queue a window may reach for a new group or place, so rank still counts. */
const LOOKAHEAD = 100;

/** The site section a page is in: its URL folder (`/sidor/klassfot/`, `/sidor/lucia/`…). */
export const pageGroup = (c: DescribeCandidate): string =>
  new URL(c.page.sourceUrl).pathname.replace(/[^/]*$/, "");

/** The first located place the page ties to the image, or none. */
const placeOf = (c: DescribeCandidate): string | undefined =>
  c.located[0] ? (c.located[0].gazetteer ?? c.located[0].name) : undefined;

/**
 * Interleave the queue (#309): batch 12 got long runs from one section (class photos, Lucia, Smeds
 * bladet) and one place (torget). Each window of `RUN` takes, in queue order, the first candidate
 * within `LOOKAHEAD` whose section and place are both new to the window; else one with a new
 * section; else the next in line. Candidates keep their order otherwise, so it is stable.
 *
 * `tierOf` (#314): the window only reaches over candidates in the same tier as the next in line, so
 * mixing never pulls a portrait ahead of a located outdoor view. The queue must be sorted by tier.
 */
export function mixRuns(
  queue: readonly DescribeCandidate[],
  tierOf: (c: DescribeCandidate) => number = () => 0,
): DescribeCandidate[] {
  const rest = [...queue];
  const out: DescribeCandidate[] = [];
  let groups = new Set<string>();
  let places = new Set<string>();
  while (rest.length > 0) {
    if (out.length % RUN === 0) {
      groups = new Set();
      places = new Set();
    }
    const head = tierOf(rest[0] as DescribeCandidate);
    let end = 1;
    while (
      end < Math.min(LOOKAHEAD, rest.length) &&
      tierOf(rest[end] as DescribeCandidate) === head
    )
      end++;
    const window = rest.slice(0, end);
    const newPlace = (c: DescribeCandidate) => {
      const p = placeOf(c);
      return p === undefined || !places.has(p);
    };
    const newGroup = (c: DescribeCandidate) => !groups.has(pageGroup(c));
    let i = window.findIndex((c) => newGroup(c) && newPlace(c));
    if (i < 0) i = window.findIndex(newGroup);
    if (i < 0) i = 0;
    // `splice` removes the pick from `rest` and returns it, like `Array.prototype.splice` anywhere.
    const [pick] = rest.splice(i, 1) as [DescribeCandidate];
    out.push(pick);
    groups.add(pageGroup(pick));
    const p = placeOf(pick);
    if (p !== undefined) places.add(p);
  }
  return out;
}
