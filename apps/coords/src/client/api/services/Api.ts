import {
  CoordsIgnoreResponse,
  CoordsNextResponse,
  type CoordsSaveRequest,
  CoordsSaveResponse,
} from "@tuttemuj/schema";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

// The local coords server (src/server). `/api` is forwarded to it by Vite, so there is no CORS.

/** The local server did not answer, or answered badly. */
export class ApiFailed extends Schema.TaggedError<ApiFailed>()("ApiFailed", {
  reason: Schema.String,
}) {}

// `Context.Service` declares a service: an interface plus a key. The query and the Commands ask
// for it with `yield* Api`; App.ts provides `Api.layer`, main.ts only the platform `HttpClient`.
export class Api extends Context.Service<
  Api,
  {
    next(skipped: ReadonlyArray<string>): Effect.Effect<CoordsNextResponse, ApiFailed>;
    save(body: typeof CoordsSaveRequest.Type): Effect.Effect<CoordsSaveResponse, ApiFailed>;
    ignore(name: string): Effect.Effect<typeof CoordsIgnoreResponse.Type, ApiFailed>;
  }
>()("coords/Api") {
  static readonly layer = Layer.effect(
    Api,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;

      /** POST JSON and decode the answer with the Schema the server encoded it with. */
      const post = <A, I>(path: string, body: unknown, schema: Schema.Codec<A, I>) =>
        client
          .execute(
            HttpClientRequest.post(`/api${path}`).pipe(HttpClientRequest.bodyJsonUnsafe(body)),
          )
          .pipe(
            Effect.flatMap(HttpClientResponse.filterStatusOk),
            Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
            Effect.mapError((error) => new ApiFailed({ reason: error.message })),
          );

      return Api.of({
        next: (skipped) => post("/next", { skipped }, CoordsNextResponse),
        save: (body) => post("/save", body, CoordsSaveResponse),
        ignore: (name) => post("/ignore", { name }, CoordsIgnoreResponse),
      });
    }),
  );
}
