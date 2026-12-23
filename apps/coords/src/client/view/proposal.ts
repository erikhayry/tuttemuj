import type { CoordsProposalDraft } from "@tuttemuj/schema";
import type { Html } from "foldkit/html";
import { externalLink, type H } from "./shared.ts";

const SOURCE: Record<NonNullable<CoordsProposalDraft["source"]>, string> = {
  osm: "OpenStreetMap",
  pages: "the pages",
};

const osmAt = ({ lat, lng }: { lat: number; lng: number }) =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
const googleAt = ({ lat, lng }: { lat: number; lng: number }) =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** What /coords-propose found. Check it on a map before pressing Enter. */
export const proposalView = (h: H, proposal: CoordsProposalDraft): Html => {
  const point = proposal.location;
  return h.div(
    [h.Class(point ? "proposal" : "proposal proposal-none")],
    [
      h.p(
        [h.Class("proposal-title")],
        [
          point && proposal.source
            ? `Proposed from ${SOURCE[proposal.source]}`
            : "No point proposed",
        ],
      ),
      h.p([], [proposal.evidence]),
      ...(point
        ? [
            h.p(
              [h.Class("map-links")],
              [
                externalLink(h, osmAt(point), "Check on OpenStreetMap"),
                externalLink(h, googleAt(point), "Check on Google Maps"),
                ...(proposal.osmUrl ? [externalLink(h, proposal.osmUrl, "OSM object")] : []),
              ],
            ),
          ]
        : []),
    ],
  );
};
