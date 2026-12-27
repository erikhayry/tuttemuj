import { Context, Effect, Layer, Schema, Stream, SubscriptionRef } from "effect";
import { Spot } from "../api/services/Api.ts";
import { Geolocation } from "../geolocation.ts";

// The simulated position, shared by the dev map (which sets it) and the app (which reads it as its
// `Geolocation`). `vite dev` only: main.ts loads this folder with a dynamic `import()`.

/** Torget, the market square: where the map starts the first time. */
export const TORGET: Spot = { lat: 63.5225, lng: 22.5306 };

const STORAGE_KEY = "tuttemuj.dev.position";

/** The last simulated position from local storage, or Torget. */
export const loadPosition = (): Spot => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? Schema.decodeUnknownSync(Spot)(JSON.parse(saved)) : TORGET;
  } catch {
    return TORGET;
  }
};

export class DevPosition extends Context.Service<
  DevPosition,
  {
    readonly set: (spot: Spot) => Effect.Effect<void>;
    readonly get: Effect.Effect<Spot>;
    readonly changes: Stream.Stream<Spot>;
  }
>()("dev/DevPosition") {
  // A `SubscriptionRef` is a mutable cell whose `changes` is a Stream of every new value: a tiny
  // observable store, like a Zustand store with `subscribe`.
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const ref = yield* SubscriptionRef.make(loadPosition());
      return {
        set: (spot) =>
          SubscriptionRef.set(ref, spot).pipe(
            Effect.tap(() =>
              Effect.sync(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(spot))),
            ),
          ),
        get: SubscriptionRef.get(ref),
        // `changes` starts with the current value; drop it so only real moves count.
        changes: SubscriptionRef.changes(ref).pipe(Stream.drop(1)),
      };
    }),
  );
}

/**
 * The app's `Geolocation` in `vite dev`: "Tillåt plats" gives the simulated position, and every
 * move on the map reaches the app as a GPS update would.
 */
export const devGeolocation = Layer.effect(
  Geolocation,
  Effect.gen(function* () {
    const position = yield* DevPosition;
    return { current: position.get, moves: position.changes };
  }),
);
