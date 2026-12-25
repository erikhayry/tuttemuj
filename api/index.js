// The Vercel Function for the v1 API. `vercel.json` rewrites every `/api/*` request here; a rewrite
// keeps the URL the browser asked for, so the handler sees `/api/buttons/...`, removes the `/api`
// prefix and routes it like the Node server does.
//
// `_bundle/handler.mjs` is the Effect API bundled into one file by Vercel's build command
// (`pnpm --filter @tuttemuj/api build:vercel`). Files under `api/_*` are not functions themselves.
// A bundle is needed because the workspace packages export `.ts` files, which Vercel does not run.
export { default } from "./_bundle/handler.mjs";
