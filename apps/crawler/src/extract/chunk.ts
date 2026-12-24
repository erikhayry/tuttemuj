import { CHUNK_OVERLAP_CHARS, CHUNK_SIZE_CHARS, CHUNK_THRESHOLD_CHARS } from "@tuttemuj/schema";

/**
 * Cut a long page text into parts for `/extract-pages` (#108), so a list or a long article gets all
 * its facts instead of a summary. Text up to `CHUNK_THRESHOLD_CHARS` stays one part.
 *
 * `parsePage` collapses all whitespace, so the text has no paragraph breaks. A part therefore ends
 * at the last sentence end (". ", "! ", "? ") or `[bild n]` marker in its last quarter, and the next
 * part starts about `CHUNK_OVERLAP_CHARS` earlier, at a sentence start, so a fact cut in half at
 * the border is whole in one of the two parts.
 */
export function splitText(text: string): string[] {
  if (text.length <= CHUNK_THRESHOLD_CHARS) return [text];
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    // Avoid a tiny last part: take the rest when it is less than half a part more.
    if (text.length - start <= CHUNK_SIZE_CHARS * 1.5) {
      parts.push(text.slice(start));
      break;
    }
    const end = breakBefore(text, start + CHUNK_SIZE_CHARS, start + CHUNK_SIZE_CHARS * 0.75);
    parts.push(text.slice(start, end));
    start = breakAfter(text, end - CHUNK_OVERLAP_CHARS, end);
  }
  return parts;
}

/** Sentence ends or image markers: a part may end right after one. */
const BREAK = /[.!?]\s|\[bild \d+\]\s?/g;

/** The last break position in [min, max]; `max` when there is none. */
function breakBefore(text: string, max: number, min: number): number {
  let best = max;
  BREAK.lastIndex = min;
  for (let m = BREAK.exec(text); m && m.index + m[0].length <= max; m = BREAK.exec(text))
    best = m.index + m[0].length;
  return best;
}

/** The first break position in [min, max); `min` when there is none. */
function breakAfter(text: string, min: number, max: number): number {
  BREAK.lastIndex = min;
  const m = BREAK.exec(text);
  return m && m.index + m[0].length < max ? m.index + m[0].length : min;
}
