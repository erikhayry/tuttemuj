import {
  type ButtonId,
  ButtonResultsResponse,
  ButtonsResponse,
  PlacesNearResponse,
} from "@tuttemuj/schema";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

// The v1 API is the Effect server in apps/api. `/api` is forwarded to it (see vite.config.ts), so
// the browser sees one origin and needs no CORS.

/** The API could not be reached or answered badly. A typed error, so the view can show a notice. */
export class ApiFailed extends Schema.TaggedError<ApiFailed>()("ApiFailed", {
  reason: Schema.String,
}) {}

/** A spot in the town, as the API takes it. */
export const Spot = Schema.Struct({ lat: Schema.Number, lng: Schema.Number });
export type Spot = typeof Spot.Type;

// The search radius in metres, the same for every question.
const RADIUS = "200";

const spotParams = ({ lat, lng }: Spot, radius = RADIUS) => ({
  lat: String(lat),
  lng: String(lng),
  radius,
});

/** "Visited" means within 50 m (docs/gamification.md). Only the badges ask with this radius. */
const VISIT_RADIUS = "50";

// `Context.Service` declares a service: an interface plus a key. Code asks for it with
// `yield* Api` and gets whatever Layer was provided, like React context but checked by the types.
// Queries require this service; the component provides `Api.layer`, and the entry module provides
// only the platform `HttpClient` (fetch in the browser).
export class Api extends Context.Service<
  Api,
  {
    buttons(spot: Spot): Effect.Effect<ButtonsResponse, ApiFailed>;
    results(id: ButtonId, spot: Spot): Effect.Effect<ButtonResultsResponse, ApiFailed>;
    /** The located places within the visit radius, for the badges. */
    visited(spot: Spot): Effect.Effect<PlacesNearResponse, ApiFailed>;
  }
>()("api/Api") {
  static readonly layer = Layer.effect(
    Api,
    Effect.gen(function* () {
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.mapRequestInput(HttpClientRequest.prependUrl("/api")),
      );
      const failed = (error: { readonly message: string }) =>
        new ApiFailed({ reason: error.message });

      const buttons = (spot: Spot) =>
        client.get("/buttons", { urlParams: spotParams(spot) }).pipe(
          Effect.flatMap((response) =>
            // The API answers 400 for a spot outside Nykarleby. For the visitor that is simply
            // "nothing here", not an error, so it becomes an empty list of buttons.
            response.status === 400
              ? Effect.succeed<ButtonsResponse>({ buttons: [] })
              : HttpClientResponse.filterStatusOk(response).pipe(
                  // `schemaBodyJson` decodes the body with the same Schema the server encoded it with.
                  Effect.flatMap(HttpClientResponse.schemaBodyJson(ButtonsResponse)),
                ),
          ),
          Effect.mapError(failed),
        );

      const results = (id: ButtonId, spot: Spot) =>
        client
          .get(`/buttons/${id}`, { urlParams: spotParams(spot) })
          .pipe(
            Effect.flatMap(HttpClientResponse.filterStatusOk),
            Effect.flatMap(HttpClientResponse.schemaBodyJson(ButtonResultsResponse)),
            Effect.mapError(failed),
          );

      const visited = (spot: Spot) =>
        client.get("/places/near", { urlParams: spotParams(spot, VISIT_RADIUS) }).pipe(
          Effect.flatMap((response) =>
            // Outside Nykarleby (400) there is simply nothing visited.
            response.status === 400
              ? Effect.succeed<PlacesNearResponse>({ places: [] })
              : HttpClientResponse.filterStatusOk(response).pipe(
                  Effect.flatMap(HttpClientResponse.schemaBodyJson(PlacesNearResponse)),
                ),
          ),
          Effect.mapError(failed),
        );

      return Api.of({ buttons, results, visited });
    }),
  );
}
