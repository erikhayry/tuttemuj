import { WebBadges, WebCameraPoints, WebGems, WebPlaces } from "@tuttemuj/schema";
import { Effect, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { Query } from "effect/ui";
import { ApiFailed } from "../services/Api.ts";

/** The game files as the app gets them from `public/game/` (scripts/game-data.ts). */
export const GameFiles = Schema.Struct({
  badges: WebBadges,
  gems: WebGems,
  places: WebPlaces,
  cameras: WebCameraPoints,
});
export type GameFiles = typeof GameFiles.Type;

// Static files, not the API: they change only when the data is rebuilt, and fetching them (instead
// of importing them) keeps them out of the app's script, so the first screen loads as fast as before.
export class GetGame extends Query.Service<GetGame>()("game/GetGame", {
  args: {},
  success: GameFiles,
  error: ApiFailed,
  staleTime: "1 hour",
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const file = <S extends Schema.Top>(name: string, schema: S) =>
        client
          .get(`/game/${name}`)
          .pipe(
            Effect.flatMap(HttpClientResponse.filterStatusOk),
            Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
          );
      return () =>
        Effect.all({
          badges: file("badges.json", WebBadges),
          gems: file("gems.json", WebGems),
          places: file("places.json", WebPlaces),
          cameras: file("cameras.json", WebCameraPoints),
        }).pipe(Effect.mapError((error) => new ApiFailed({ reason: error.message })));
    }),
  );
}
