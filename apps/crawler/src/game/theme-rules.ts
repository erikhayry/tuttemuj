/**
 * Keyword + entity rules that tag a page with gamification themes. Input is only our own extracted
 * facts (title, topics, summary, events), never page text.
 *
 * A page gets a theme when the theme shows up where the page is *about* it: the title, a topic,
 * the summary or an event in the theme's years. Loose words count only in the title and topics. Bump THEME_RULES_VERSION
 * in packages/schema when the output changes.
 */
import type { PageExtraction, Theme } from "@tuttemuj/schema";

type Rule = {
  /** Strict words: matched against title, topics and the summary. Event text is too noisy (a
   * company history's "the factory burned"), so events count only through `years`. */
  words: RegExp;
  /** Looser words, matched against title and topics only (a bare year, "brand", "tåg"). */
  titleWords?: RegExp;
  /** Names that are also something else (a restaurant, a village): 1 point at most, title or topic. */
  weakWords?: RegExp;
  /** An event in these years whose text matches `eventWords` also counts. */
  years?: [number, number];
  eventWords?: RegExp;
};

// `(?<![\p{L}])` / `(?![\p{L}])` are Unicode-aware word edges, because `\b` breaks on å, ä, ö.
const w = (body: string) => new RegExp(`(?<![\\p{L}])(?:${body})`, "iu");
const END = "(?![\\p{L}])";

export const THEME_RULES: Record<Theme, Rule> = {
  "1808": {
    words: w(
      "finska kriget|kriget 1808|1808[–-]0?9|1808 års krig|(?:slaget|striden|drabbningen) (?:vid|i|om) (?:jut|ny-?karleby|oravais|lappo|lapua|sävar|virta|koljonvirta|ruona|salmi|kauhajoki|alavo|siikajoki|revolax|pardala)|(?:jut(?:h)?as|oravais) slagfält|adlercreutz|sandels",
    ),
    titleWords: w("fänrik ståls?|döbelns hus"),
    weakWords: w(`döbeln${END}|jut(?:h)?as${END}`),
    years: [1808, 1809],
    eventWords: w("krig|slag|strid|rysk|ryss|trupp|soldat|armé|fiende|ockup|kosack"),
  },
  fires: {
    words: w(
      "stadsbrand|storbrand|eldsvåd|staden brann|brann 1858|branden 1858|branden år 1858|nykarleby brann|brandhärj|eldhärj|lades i aska|reste sig ur askan",
    ),
    years: [1858, 1858],
    eventWords: w("brand|brann|eld"),
    titleWords: w(
      `brand(?:en|er|erna)?${END}|brann${END}|brinner|brinnande|nedbrann|nedbrunn|eldsvåd|brändes`,
    ),
  },
  topelius: {
    // Word end, so "Topeliusesplanaden" and "Topeliusparken" (street and park names) do not count.
    words: w(`topelius${END}`),
  },
  seminary: {
    words: w("seminari(?!egatan)|seminarist"),
  },
  sea: {
    words: w(
      "skepp|fartyg|sjöfart|redare|rederi|briggen|barkskepp|skonare|skonert|galeas|segelfartyg|ångfartyg|kofferdi|sjöfarare|förlist|skeppsbygg|skeppsvarv|sjömanshus|lotsväsen|hamnarna",
    ),
    titleWords: w("sjökapten|sjöman|sjömän|skeppare|ångare|ångbåt|hamn|lots|båk"),
  },
  railway: {
    words: w(
      "järnvägen|järnvägsbygg|järnvägsbro|järnvägslinj|nykarlebybanan|kovjokibanan|banan till (?:kovjoki|nykarleby)|lokomotiv|lokstall|smalspår|rälsbuss|banvakt|bangård|nykarleby[–-]kovjoki|kovjoki[–-]nykarleby",
    ),
    titleWords: w(`järnväg|tåg${END}|tåget|stins|station${END}|stationen`),
  },
};

export const THEMES = Object.keys(THEME_RULES) as Theme[];

/** Why a page got a theme: the signals that matched and their score (for review). */
export type ThemeHit = { theme: Theme; score: number; signals: string[] };

/** A page needs this score: a title hit alone, or two weaker signals (topic + summary, …). */
export const MIN_SCORE = 2;

/** Menus and empty pages are never "about" a theme. */
const SKIP_TYPES = new Set(["menu", "empty"]);

const first = (re: RegExp | undefined, text: string) => (re ? re.exec(text)?.[0] : undefined);

const scoreTheme = (page: PageExtraction, theme: Theme): ThemeHit => {
  const rule = THEME_RULES[theme];
  const signals: string[] = [];
  let score = 0;
  const title = first(rule.words, page.title) ?? first(rule.titleWords, page.title);
  if (title) {
    score += 2;
    signals.push(`title:${title}`);
  }
  const topics = page.topics.join(" | ");
  const topic = first(rule.words, topics) ?? first(rule.titleWords, topics);
  if (topic) {
    score += 1;
    signals.push(`topic:${topic}`);
  }
  const summary = first(rule.words, page.summary);
  if (summary) {
    score += 1;
    signals.push(`summary:${summary}`);
  }
  const weak = first(rule.weakWords, `${page.title} | ${topics}`);
  if (weak) {
    score += 1;
    signals.push(`weak:${weak}`);
  }
  const event = page.events.find((e) => eventInYears(rule, e));
  if (event) {
    score += 1;
    signals.push(`event:${event.date?.year}`);
  }
  return { theme, score, signals };
};

export const pageThemeHits = (page: PageExtraction): ThemeHit[] =>
  page.pageType !== undefined && SKIP_TYPES.has(page.pageType)
    ? []
    : THEMES.map((t) => scoreTheme(page, t)).filter((h) => h.score >= MIN_SCORE);

type PageEvent = PageExtraction["events"][number];

const eventInYears = (rule: Rule, e: PageEvent) => {
  const y = e.date?.year;
  return (
    rule.years !== undefined &&
    rule.eventWords !== undefined &&
    y !== undefined &&
    y >= rule.years[0] &&
    y <= rule.years[1] &&
    rule.eventWords.test(`${e.title}. ${e.description ?? ""}`)
  );
};

/**
 * Themes of an event by its year (1808–09 war events, the 1858 fire), used to tag the places it
 * names. Word matches on events alone are too loose for places ("the seminary opened" in a town).
 */
export const eventThemes = (event: PageEvent): Theme[] =>
  THEMES.filter((theme) => eventInYears(THEME_RULES[theme], event));
