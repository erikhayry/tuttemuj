import { ButtonId, ButtonResultsResponse } from "@tuttemuj/schema";
import { Effect } from "effect";
import { Query } from "effect/ui";
import { Api, ApiFailed, Spot } from "../services/Api.ts";

/** The results of one button at one spot. Each (button, spot) pair is its own cache entry. */
export class GetButtonResults extends Query.Service<GetButtonResults>()("api/GetButtonResults", {
  args: { id: ButtonId, ...Spot.fields },
  success: ButtonResultsResponse,
  error: ApiFailed,
  staleTime: "5 minutes",
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ id, ...spot }) => api.results(id, spot);
    }),
  );
}
