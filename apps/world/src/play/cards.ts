import { PlaceCard, type WorldMarker } from "@tuttemuj/schema";
import { Schema } from "effect";

/** A located place with a card: what one pickup in play mode stands for. */
export type Pickup = { readonly marker: WorldMarker; readonly card: PlaceCard };

/**
 * Load data/game/cards.json (#139) only when play mode first starts: `import()` makes Vite
 * split it into its own chunk, so the free-camera viewer doesn't pay for it.
 * Decoded at the boundary like every file; only places that have a marker become pickups.
 */
export const loadPickups = async (markers: ReadonlyArray<WorldMarker>) => {
  const json = (await import("../../../../data/game/cards.json")).default;
  const cards = Schema.decodeUnknownSync(Schema.Array(PlaceCard))(json);
  const byId = new Map(cards.map((c) => [c.placeId, c]));
  return markers.flatMap((marker): Pickup[] => {
    const card = byId.get(marker.id);
    return card ? [{ marker, card }] : [];
  });
};
