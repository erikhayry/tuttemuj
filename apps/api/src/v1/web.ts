/** The v1 API as a web handler (Request → Response), for the Vercel Function in `api/index.ts`. */
import { Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { makeAppLayer } from "./app.ts";

// `toWebHandler` builds the Layer once and returns a plain `(Request) => Promise<Response>`, the
// same shape as a `fetch` handler in Vercel, Cloudflare or Deno. Compare with Hono's `app.fetch`.
// Build it at module scope so warm function instances reuse the Supabase client.
// The routes need a few platform services (`HttpPlatform`, `Path`, an ETag generator, a file
// system). The Node server gets them from `NodeHttpServer`; here `HttpServer.layerServices` gives
// light versions with a no-op file system, which is enough because the API serves no files.
const { handler } = HttpRouter.toWebHandler(
  makeAppLayer().pipe(Layer.provide(HttpServer.layerServices)),
);

/**
 * The app calls `/api/...` on its own origin. The API's routes have no `/api` prefix, so it is
 * removed here, the same way Vite's dev proxy does (`apps/web/vite.config.ts`).
 */
export const stripApiPrefix = (request: Request): Request => {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api(?=\/|$)/, "");
  url.pathname = path === "" ? "/" : path;
  return new Request(url, request);
};

export const handleApiRequest = (request: Request): Promise<Response> =>
  handler(stripApiPrefix(request));

// A `fetch` handler object: the shape Vercel's Node runtime (and Cloudflare, Deno, Bun) accepts.
export default { fetch: handleApiRequest };
