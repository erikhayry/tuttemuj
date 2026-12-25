/** The v1 API: `pnpm --filter @tuttemuj/api dev:v1` (reads the root .env). No Claude or Voyage calls. */
import { createServer } from "node:http";
import { NodeHttpServer, NodeRuntime } from "@effect/platform-node";
import { envInt, readEnv } from "@tuttemuj/schema";
import { Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { makeAppLayer } from "./app.ts";

const { PORT } = readEnv(Schema.Struct({ PORT: envInt(8787) }));

// `HttpRouter.serve` turns the routes into a server Layer; the Node HTTP server is provided under it.
const Server = HttpRouter.serve(makeAppLayer()).pipe(
  Layer.provide(NodeHttpServer.layer(createServer, { port: PORT })),
);

// `Layer.launch` builds the stack and keeps it running until the process is stopped.
Layer.launch(Server).pipe(NodeRuntime.runMain);
