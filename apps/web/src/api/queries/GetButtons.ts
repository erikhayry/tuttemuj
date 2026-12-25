import { ButtonsResponse } from "@tuttemuj/schema";
import { Effect } from "effect";
import { Query } from "effect/ui";
import { Api, ApiFailed, Spot } from "../services/Api.ts";

// A Query is a cached read, like a React Query `useQuery` declared once. The runtime fetches it
// while a component lists it, keeps one cache entry per args and drops answers for args nobody
// shows any more. `toLayer` captures `Api` when the Layer is built, so a component requires only
// `GetButtons`, never `Api`.
export class GetButtons extends Query.Service<GetButtons>()("api/GetButtons", {
  args: Spot.fields,
  success: ButtonsResponse,
  error: ApiFailed,
  staleTime: "5 minutes",
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return (spot) => api.buttons(spot);
    }),
  );
}
