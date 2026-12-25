/** The v1 API as one Layer, shared by the Node server (`server.ts`) and the web handler (`web.ts`). */
import { EnvSecret, EnvUrl, readEnv } from "@tuttemuj/schema";
import { Layer, Schema } from "effect";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";
import { Api } from "./api.ts";
import { Db } from "./db.ts";
import { ButtonsHandlers, PlacesHandlers, SystemHandlers } from "./handlers.ts";

// The secrets are read here, on the server side only. The web app never imports this file, so they
// cannot end up in its build (`scripts/check-web-secrets.ts` checks that after every build).
const DbEnv = Schema.Struct({ SUPABASE_URL: EnvUrl, SUPABASE_SECRET_KEY: EnvSecret });

/** All routes (the API, `/openapi.json` and the `/docs` page), with `Db` built from the environment. */
export const makeAppLayer = (env: NodeJS.ProcessEnv = process.env) => {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = readEnv(DbEnv, env);

  // A Layer describes how to build part of the app and what it needs, like a dependency-injection
  // module. They are stacked with `Layer.provide`; the server or web handler then runs the stack.
  const DbLive = Db.layerSupabase(SUPABASE_URL, SUPABASE_SECRET_KEY);
  // Each handler group asks for `Db` when it is built, so `Db` is provided under the groups.
  const ApiRoutes = HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(
    Layer.provide([PlacesHandlers, ButtonsHandlers, SystemHandlers]),
    Layer.provide(DbLive),
  );

  // Documentation page for the API, generated from the same definition.
  const DocsRoute = HttpApiScalar.layer(Api, { path: "/docs" });

  return Layer.mergeAll(ApiRoutes, DocsRoute);
};
