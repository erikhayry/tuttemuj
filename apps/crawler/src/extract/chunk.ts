import { CHUNK_OVERLAP_CHARS, CHUNK_SIZE_CHARS, CHUNK_THRESHOLD_CHARS } from "@tuttemuj/schema";

/**
 * Cut a long page text into parts for `/extract-pages` (#108), so a list or a long article gets all
 * its facts instead of a summary. Text up to `CHUNK_THRESHOLD_CHARS` stays one part.
 *
 * A part ends at the last paragraph break (`parsePage` puts each block on its own line) in its last
 * quarter; a paragraph longer than that is cut at a sentence end (". ", "! ", "? ") or `[bild n]`
 * marker. The next part starts about `CHUNK_OVERLAP_CHARS` earlier, at the start of a paragraph or
 * sentence, so a fact cut in half at the border is whole in one of the two parts.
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
  const newline = text.lastIndexOf("\n", max - 1) + 1;
  if (newline > min) return newline;
  let best = max;
  BREAK.lastIndex = min;
  for (let m = BREAK.exec(text); m && m.index + m[0].length <= max; m = BREAK.exec(text))
    best = m.index + m[0].length;
  return best;
}

/** The first break position in [min, max); `min` when there is none. */
function breakAfter(text: string, min: number, max: number): number {
  const newline = text.indexOf("\n", min) + 1;
  if (newline > 0 && newline < max) return newline;
  BREAK.lastIndex = min;
  const m = BREAK.exec(text);
  return m && m.index + m[0].length < max ? m.index + m[0].length : min;
}
