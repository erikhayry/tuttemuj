import { message as t } from "@tuttemuj/messages";
import type { Lang, Progress, WebPlaces } from "@tuttemuj/schema";
import { AppMessage } from "../../message.ts";
import type { H } from "../shared.ts";

/** Platser: the visited places, newest first, each linking to its main page on the site. */
export const placesPanel = (h: H, lang: Lang, progress: Progress, places: WebPlaces) => {
  const visited = Object.entries(progress.visits)
    .flatMap(([id, date]) => {
      const place = places[id];
      return place ? [{ id, date, ...place }] : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, "sv"));
  if (visited.length === 0) return h.p.class("muted").children(t(lang, "collection.places.empty"));
  return h.div.class("stack").children(
    h.p.class("muted").children(t(lang, "collection.places.count", { count: visited.length })),
    h.ul.class("stack").children(
      visited.map((place) =>
        h.li
          .key(place.id)
          .class("card", "place-card")
          .children(
            h.p.class("result-title", "place-name").children(place.name),
            h.a
              .attrs({ href: place.mainPage, target: "_blank", rel: "noopener" })
              .on("click", AppMessage.ClickedSource({ url: place.mainPage }))
              .class("source-link")
              .children(t(lang, "source.read-more")),
          ),
      ),
    ),
  );
};
