/**
 * Event typing for the conflict-candidate builder (#154, #168): which kind of event a title names,
 * and whether it is a stage (start / finish) of a longer one. Plain string rules, no AI.
 */

/**
 * Whole-word match. JS `\b` only knows ASCII letters, so "dör" would not end at "ö"; the `u` flag
 * and `\p{L}` (any letter) make the word edges work for Swedish.
 */
const word = (alternatives: string) => new RegExp(`(?<!\\p{L})(${alternatives})(?!\\p{L})`, "u");

/** Title words → event type. First match wins, so the more specific rules come first. */
const TYPES: readonly (readonly [string, RegExp])[] = [
  ["born", word("föds|född")],
  ["died", word("dör|död|avlider|avled|omkommer|stupar")],
  ["battle", word("slaget|striden|strid")],
  // "brand" but not "brandkår", "brandvakt"…: those are about fire safety, not a fire.
  [
    "fire",
    /(brinner|brand(?!kår|station|försäkr|chef|man|mäst|syn|vakt|ordning|kommission|redskap|spruta|skydd|elius)|eldsvåda|förstörs av eld|brann)/,
  ],
  ["demolished", word("rivs|revs|rivning")],
  ["inaugurated", word("invigs|invigdes|invigning")],
  ["built", /(byggs|byggdes|uppförs|uppfördes|bygge|byggande|färdigställs|blir klar)/],
  ["founded", word("grundas|grundades|bildas|bildades|grundläggs|instiftas")],
  ["opened", word("öppnas|öppnades|öppnar|tas i bruk|startar|inleds")],
  ["closed", word("stängs|läggs ned|läggs ner|upphör|nedläggs|indras")],
  ["moved", word("flyttas|flyttades|flyttar")],
  ["sold", word("säljs|såldes|köps|köpte|köper")],
];

/** A title about something later or in memory of the event, e.g. "Stadsplan efter branden". */
const LATER = /(?<!\p{L})(efter|före|minne|jubileum|årsdag)/u;

/** A title that names one stage of a longer job: begun, or finished. */
const START = /(påbörja|inleds|börjar|grundsten|spadtag|byggstart|startar)/;
const FINISH = /(färdig|blir klar|slutför|fullbord|avslutas)/;

export function eventType(title: string): string | undefined {
  const t = title.toLowerCase();
  if (LATER.test(t)) return undefined;
  return TYPES.find(([, re]) => re.test(t))?.[0];
}

export type Stage = "start" | "finish" | "whole";

export function eventStage(title: string): Stage {
  const t = title.toLowerCase();
  if (START.test(t)) return "start";
  if (FINISH.test(t)) return "finish";
  return "whole";
}

/** Types where a job may run over a year end, so adjacent years can be stages of one event. */
export const SPANNING_TYPES = new Set(["built", "demolished", "moved", "sold"]);
