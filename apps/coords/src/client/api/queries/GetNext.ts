import { CoordsNextResponse } from "@tuttemuj/schema";
import { Effect, Schema } from "effect";
import { Query } from "effect/ui";
import { Api, ApiFailed } from "../services/Api.ts";

// The place to show next, as a Query: a cached read the runtime fetches while the component
// lists it (like React Query's `useQuery`). There is one cache entry per args.
//
// `round` is not sent to the server. It only makes new args: after a save, an ignore or "Try
// again" the skipped list can be the same, but the answer is not, so `update` bumps `round`
// and the query fetches again (like adding a counter to a React Query key).
export class GetNext extends Query.Service<GetNext>()("coords/GetNext", {
  args: { skipped: Schema.Array(Schema.String), round: Schema.Number },
  success: CoordsNextResponse,
  error: ApiFailed,
  // Never refetch the same args by itself (for example when the tab gets focus again): a new
  // answer would reset the coordinate field while the user is typing.
  staleTime: "Infinity",
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ skipped }) => api.next(skipped);
    }),
  );
}
