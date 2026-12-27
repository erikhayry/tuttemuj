// Which looks are distinctive enough to tell landmarks apart (#378). Pure word checks on our own
// evidence words, used by `landmarkLooks`. JavaScript's `\b` and `\w` know only ASCII letters, so
// word edges are `(?<!\p{L})` / `(?!\p{L})` and word letters `\p{L}` ("över", "träbron").

/**
 * Where in the frame the thing is, not how it looks: "till höger", "i förgrunden", "mitt i bilden".
 * Removed from a look, since the next picture is taken from somewhere else.
 */
const FRAME_POSITION =
  /\s*(?<!\p{L})(?:(?:längst\s+)?till\s+(?:höger|vänster)(?!\s+om)(?:\s+i\s+bilden)?|i\s+(?:förgrunden|bakgrunden|mitten|bildens\s+\p{L}+)|mitt\s+i\s+bilden|i\s+bilden)(?!\p{L})/giu;

/**
 * Where the thing is next to something else ("bakom bron", "vid älven", "framför kyrkan"): to the
 * end of the clause. Only cut when judging the look, so another thing's feature ("bakom bron")
 * does not count for this one; the stored look keeps it as context.
 */
const RELATIVE_POSITION =
  /\s*(?<!\p{L})(?:bakom|framför|vid|över|intill|bredvid|ovanför|nedanför|nära|mot|längs|mellan|bortom|strax|stämmer|som)(?!\p{L}).*$/iu;

/** A feature that sets a building or structure apart on its own. */
const FEATURE =
  /(?<!\p{L})(?:(?:hörn|kyrk)?torn\p{L}*|spir\p{L}*|lanternin\p{L}*|kupol\p{L}*|cistern\p{L}*|valv\p{L}*|rund\p{L}*\s+topp\p{L}*|\p{L}*bro(?:n|ar|arna|ns)?|räcke\p{L}*|stenkar\p{L}*|gavelfönster\p{L}*|paviljong\p{L}*|skylt\p{L}*|damm\p{L}*)(?!\p{L})/iu;
const COLOUR =
  /(?<!\p{L})(?:röd\p{L}*|rött|vit\p{L}*|gul\p{L}*|grå\p{L}*|grön\p{L}*|blå\p{L}*|svart\p{L}*|brun\p{L}*)(?!\p{L})/iu;
/** A shape word: only distinctive together with a colour ("vita stugan med gavel"). */
const SHAPE =
  /(?<!\p{L})(?:rund\p{L}*|halvrund\p{L}*|gavel\p{L}*|kvadratisk\p{L}*|åttkantig\p{L}*|smal\p{L}*|hög\p{L}*)(?!\p{L})/iu;

/** Words that say nothing about the look ("Tornet syns tydligt" is only "Tornet"). */
const FILLER = /(?<!\p{L})(?:syns|synlig\p{L}*|tydlig\p{L}*|också|här|även)(?!\p{L})/giu;

/** Below this many letters, what is left after positions and filler is too little ("Bron"). */
const MIN_CORE_LENGTH = 15;

/** The look without frame positions, and without comma parts that were only a position. */
export const withoutFramePosition = (look: string) =>
  look
    .split(/,\s*/)
    // "spira bakom till höger" → "spira bakom" → "spira": no word left hanging at the end.
    .map((part) =>
      part
        .replace(FRAME_POSITION, "")
        .replace(/\s+(?:bakom|framför|och|med)$/iu, "")
        .trim(),
    )
    .filter((part) => part !== "" && !/^syns$/iu.test(part))
    .join(", ");

/**
 * Whether a look names something that tells the landmark apart: a feature word (torn, spira,
 * lanternin, valv, bro, kupol…) or a colour together with a shape, in the part that is about the
 * thing itself (positions and "next to X" cut away).
 */
export const isDistinctiveLook = (look: string) => {
  const core = look
    .split(/,\s*/)[0]
    ?.replace(FRAME_POSITION, "")
    .replace(RELATIVE_POSITION, "")
    .trim();
  if (!core || core.replace(FILLER, "").replace(/\s+/g, " ").trim().length < MIN_CORE_LENGTH)
    return false;
  return FEATURE.test(core) || (COLOUR.test(core) && SHAPE.test(core));
};
