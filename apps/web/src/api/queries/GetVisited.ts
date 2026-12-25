import { PlacesNearResponse } from "@tuttemuj/schema";
import { Effect } from "effect";
import { Query } from "effect/ui";
import { Api, ApiFailed, Spot } from "../services/Api.ts";

/** The located places within 50 m of a spot: the places the visitor is visiting now. */
export class GetVisited extends Query.Service<GetVisited>()("api/GetVisited", {
  args: Spot.fields,
  success: PlacesNearResponse,
  error: ApiFailed,
  staleTime: "5 minutes",
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return (spot) => api.visited(spot);
    }),
  );
}
