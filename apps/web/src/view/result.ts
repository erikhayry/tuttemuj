import { message as t } from "@tuttemuj/messages";
import type { ButtonResult, Lang, WebGem } from "@tuttemuj/schema";
import { Match } from "effect";
import { AppMessage } from "../message.ts";
import { gemRibbon } from "./gem.ts";
import type { H } from "./shared.ts";

/**
 * Every answer links to the page it comes from. The click also tells `update`, which records the
 * page for the badges; the link opens the page as usual (no `preventDefault`).
 */
const sourceLink = (h: H, lang: Lang, url: string, title?: string) =>
  h.a
    .attrs({ href: url, target: "_blank", rel: "noopener" })
    .on("click", AppMessage.ClickedSource({ url }))
    .class("source-link")
    .children(title ? t(lang, "source.from", { title }) : t(lang, "source.read-more"));

// A 1×1 GIF. The test build (`--mode bombadil`) shows it instead of the site's images, so random
// clicking never loads them (the crawl is polite, so are the tests). The Playwright tests still
// check the real addresses.
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";
const imageSrc = (url: string): string => (import.meta.env.MODE === "bombadil" ? PIXEL : url);

const yearText = (lang: Lang, year: number | undefined, circa = false): string =>
  year === undefined ? "" : t(lang, circa ? "year.circa" : "year.single", { year });

const spanText = (lang: Lang, start?: number, end?: number): string =>
  start !== undefined && end !== undefined
    ? t(lang, "years.range", { start, end })
    : start !== undefined
      ? t(lang, "years.from", { start })
      : end !== undefined
        ? t(lang, "years.until", { end })
        : "";

/** The text of one result; each kind of result has its own shape. */
const resultLines = (lang: Lang, r: ButtonResult): { heading: string; body: string } =>
  Match.value(r).pipe(
    Match.discriminatorsExhaustive("button")({
      "who-lived-here": (r) => ({
        heading: r.personName,
        body: [t(lang, `relation.${r.relation}`), spanText(lang, r.startYear, r.endYear)]
          .filter(Boolean)
          .join(" · "),
      }),
      "what-happened-here": (r) => ({
        heading: [yearText(lang, r.year, r.circa), r.title].filter(Boolean).join(" – "),
        body: r.description ?? "",
      }),
      "stories-from-here": (r) => ({ heading: r.pageTitle, body: r.summary }),
      "old-images-from-here": (r) => ({ heading: r.pageTitle, body: yearText(lang, r.year) }),
      "old-maps": (r) => ({ heading: r.pageTitle, body: r.summary }),
      "what-was-here": (r) => ({
        heading: r.use,
        body: spanText(lang, r.startYear, r.endYear),
      }),
      "who-worked-here": (r) => ({
        heading: r.personName ?? r.use ?? r.pageTitle,
        body: [
          r.relation ? t(lang, `relation.${r.relation}`) : "",
          spanText(lang, r.startYear, r.endYear),
        ]
          .filter(Boolean)
          .join(" · "),
      }),
      "why-the-name": (r) => ({ heading: r.placeName, body: r.nameOrigin }),
      "on-this-day": (r) => ({
        heading: [yearText(lang, r.year, r.circa), r.title].filter(Boolean).join(" – "),
        body: r.description ?? "",
      }),
      nearby: (r) => ({
        heading: r.placeName,
        body: t(lang, "distance.metres", { distance: r.distanceM }),
      }),
    }),
  );

/** One result card. `gem`: the gem it holds when the visitor stands within 60 m. */
export const resultView = (h: H, lang: Lang, r: ButtonResult, gem?: WebGem) => {
  const { heading, body } = resultLines(lang, r);
  const place = r.button === "nearby" ? "" : r.placeName;
  // No `key`: results can repeat (one page, several images), and the list is replaced whole.
  return h.li
    .class("card")
    .attrs({ "data-gem": gem ? "" : undefined })
    .children(
      gem && gemRibbon(h, lang, gem, body),
      // Old images are loaded from nykarlebyvyer.nu and link to their page; they are never rehosted.
      r.button === "old-images-from-here" &&
        h.a
          .attrs({ href: r.sourceUrl, target: "_blank", rel: "noopener" })
          .on("click", AppMessage.ClickedSource({ url: r.sourceUrl }))
          .children(
            h.img
              .attrs({
                src: imageSrc(r.imageUrl),
                alt: t(lang, "image.alt", { place: r.placeName }),
                loading: "lazy",
              })
              .class("result-image"),
          ),
      h.p.class("result-title").children(heading),
      body && h.p.class("result-body").children(body),
      place &&
        h.p
          .class("result-meta")
          .children(`${place} · ${t(lang, "distance.metres", { distance: r.distanceM })}`),
      "sourceUrl" in r &&
        sourceLink(h, lang, r.sourceUrl, "pageTitle" in r ? r.pageTitle : undefined),
      // A place card has no single source page: it links to the place's main page (#176).
      r.button === "nearby" && sourceLink(h, lang, r.mainPage),
    );
};
