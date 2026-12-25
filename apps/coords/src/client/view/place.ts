import type { CoordsPlace } from "@tuttemuj/schema";
import type { AppModel } from "../model.ts";
import { coordsForm } from "./form.ts";
import { imagesView } from "./images.ts";
import { proposalView } from "./proposal.ts";
import { externalLink, type H } from "./shared.ts";

const mapsSearch = (query: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${query} Nykarleby`)}`;

export const placeView = (h: H, model: AppModel, place: CoordsPlace) => {
  const addresses = [...new Set(place.context.flatMap((c) => c.address ?? []))];
  return h.article
    .class("place")
    .children(
      h.section
        .class("card")
        .children(
          h.h2.class("place-name").children(place.name),
          h.p.class("muted").children(`${place.kind} · ${place.pageCount} pages`),
          place.alternateNames.length > 0 && h.p(`Also called: ${place.alternateNames.join(", ")}`),
          place.note && h.p(place.note),
          h.p
            .class("map-links")
            .children(
              [place.name, ...addresses].map((query) =>
                externalLink(h, mapsSearch(query), `Search Maps: ${query}`),
              ),
            ),
          place.proposal && proposalView(h, place.proposal),
          coordsForm(h, model),
        ),
      h.ul
        .class("context")
        .children(
          place.context.map((c) =>
            h.li(
              externalLink(h, c.sourceUrl, c.title),
              h.p(c.address ? `${c.address} · ${c.text}` : c.text),
            ),
          ),
        ),
      imagesView(h, place.images),
    );
};
