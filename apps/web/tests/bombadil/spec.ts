import { always, eventually, now } from "@antithesishq/bombadil";
import { actions, extract } from "@antithesishq/bombadil/browser";
import { sv } from "../../../../packages/messages/src/sv.ts";

// UI property tests (docs/testing.md). Bombadil clicks, scrolls, reloads and goes back at random
// in the test build (`vite build --mode bombadil`) and checks every exported property after each
// step. Exports are reported by name, so each one is a single promise of the app.
// Run it with `pnpm --filter @tuttemuj/web test:bombadil` (see tests/bombadil/run.ts).

// Bombadil's own properties: no uncaught exceptions, no unhandled promise rejections, no error
// logs, no 4xx/5xx page responses. Also its default actions (clicks, scrolling, back, reload).
export * from "@antithesishq/bombadil/browser/defaults";

const SOURCE_URL = /^https:\/\/www\.nykarlebyvyer\.nu\//;
const KEYS = Object.keys(sv);
const text = (key: keyof typeof sv) => sv[key];
/** The first part of every catalog key (`buttons`, `location`…), to spot a key the view printed. */
const PREFIXES = [...new Set(KEYS.map((k) => k.split(".")[0]))].join("|");
const RAW_KEY = new RegExp(`(^|\\s)(${PREFIXES})(\\.[a-z0-9-]+)+(\\s|$)`);
/** A `{name}` marker that `message()` left in because no value was given. */
const UNFILLED = /\{\w+\}/;

// An extractor runs in the page after every step and returns plain JSON; properties read
// `.current` of it inside their thunk, so they see the state of that step. Extractors use only
// their `state` argument (no values from this file), and the comparing is done in the properties.

/** Every piece of text in the app. */
const texts = extract((state) => {
  const main = state.document.querySelector("main.app");
  if (!main) return [];
  const walker = state.document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  while (walker.nextNode()) {
    const value = walker.currentNode.textContent?.trim();
    if (value) found.push(value);
  }
  return found;
});

/** The result cards of the open button, and which button it is (from its heading). */
const results = extract((state) => ({
  heading: state.document.querySelector("h2.section-title")?.textContent?.trim() ?? null,
  cards: [...state.document.querySelectorAll("li.card")].map((card) => ({
    hrefs: [...card.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? ""),
    hasSourceLink: card.querySelector("a.source-link") !== null,
  })),
}));

/** The name a person would hear for each button and link: its text, its image's alt text, or the
 * `<label>` around it (the settings switch has no text of its own). */
const controlNames = extract((state) =>
  [...state.document.querySelectorAll("main.app button, main.app a")].map(
    (el) =>
      el.textContent?.trim() ||
      el.querySelector("img")?.getAttribute("alt")?.trim() ||
      el.closest("label")?.textContent?.trim() ||
      "",
  ),
);

/** Every address the page loaded (scripts, styles, API calls, images) that is not on its own
 * origin. Bombadil's spec runtime has no `URL`, so the prefix is compared as text. */
const foreignRequests = extract((state) => {
  const own = `${state.window.location.origin}/`;
  return state.window.performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith(own));
});

/** The notices the app shows, as their visible text. */
const notices = extract((state) =>
  [...state.document.querySelectorAll(".notice p")].map((p) => p.textContent?.trim() ?? ""),
);

/** The grey status lines, such as "Letar…" (loading). */
const statusLines = extract((state) =>
  [...state.document.querySelectorAll("p.muted")].map((p) => p.textContent?.trim() ?? ""),
);
const isLoading = () => statusLines.current.includes(text("status.loading"));

/** For each button in an open dialog: whether a tap on its centre reaches it. Skipped while the
 * dialog fades in or out. Toasts are kept above a dialog, so they could cover its buttons (#286). */
const dialogButtonsReached = extract((state) => {
  const dialog = state.document.querySelector(".dialog");
  if (!dialog || dialog.matches("[data-starting-style],[data-ending-style]")) return [];
  return [...dialog.querySelectorAll("button")].map((button) => {
    const box = button.getBoundingClientRect();
    const hit = state.document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return hit !== null && button.contains(hit);
  });
});

/** Every result links to its page on nykarlebyvyer.nu. `nearby` lists places, which have many
 * pages, so its cards need no link; any link they do have must still go to the site. */
export const resultsLinkToTheSite = always(() => {
  const { heading, cards } = results.current;
  const isNearby = heading === text("buttons.nearby.label");
  return cards.every(
    (card) => card.hrefs.every((href) => SOURCE_URL.test(href)) && (isNearby || card.hasSourceLink),
  );
});

/** The app talks only to its own origin (the API is under `/api`): no AI, no Voyage, and in the
 * test build not nykarlebyvyer.nu either, since its images are swapped for a pixel. */
export const onlyOwnOriginRequested = always(() => foreignRequests.current.length === 0);

/** No raw message key (`buttons.nearby.label`) or unfilled `{marker}` is ever on screen. */
export const noRawMessageKeys = always(() =>
  texts.current.every((t) => !RAW_KEY.test(t) && !UNFILLED.test(t) && !KEYS.includes(t)),
);

/** Every button and link has a name: no empty buttons. */
export const noEmptyControls = always(() => controlNames.current.every((name) => name !== ""));

/** The list only offers buttons that have results here, so no button leads to "no hits". */
export const noButtonLeadsToNothing = always(() =>
  notices.current.every((n) => n !== text("results.empty")),
);

/** The API answers well-formed questions, so the "something went wrong" notice never shows. */
export const noErrorNotice = always(() => notices.current.every((n) => n !== text("status.error")));

/** "Letar…" (loading) always ends within 10 seconds. */
export const loadingEnds = always(
  now(isLoading).implies(eventually(() => !isLoading()).within(10, "seconds")),
);

/** Nothing (such as a toast) covers the buttons of an open dialog. A modal dialog blocks the rest
 * of the page, so covered buttons leave the visitor, and Bombadil, with nothing to tap. */
export const dialogButtonsReachable = always(() =>
  dialogButtonsReached.current.every((reached) => reached),
);

// ACTIONS
// While "Letar…" shows there is nothing to tap, and the default actions wait only once in a row
// and never reload right after a wait, so Bombadil would stop with "no actions available" when an
// answer takes longer than one wait. Waiting is always possible while loading.
export const waitWhileLoading = actions(() => (isLoading() ? ["Wait"] : []));
