import { DevToolsVite } from "@effect/ui-devtools/node";
import { defineConfig } from "vite";
import { devPlaces } from "./scripts/dev-places.ts";

// In development the app calls `/api/...`, and Vite forwards it to the local Effect server
// (`pnpm --filter @tuttemuj/api dev:v1`), so the browser sees one origin and needs no CORS.
// The UI tests run their own API on another port, so they never reach a server that was already up.
const API_PORT = process.env.API_PORT ?? "8787";

// `vite preview` (the built app) uses the same proxy.
export default defineConfig({
  plugins: [
    // Effect UI DevTools: a button in the bottom-right corner of the page during `vite dev` only
    // (the plugin skips `vite build` and `vite preview`, so none of it ships). Opened, it shows
    // the message log: each Message, the Model before and after `update` (changed fields
    // marked), the Commands that update issued and how each run ended, plus "Time travel" to
    // repaint the page at an earlier message. It is Foldkit's built-in devTools (message list +
    // Model per step) with Commands, query results and the component tree added.
    // It hooks into `BrowserHost.mount` itself, so main.ts needs no change. It also starts a
    // local MCP server (http://127.0.0.1:4774/mcp) that agents can use to read the app's state.
    DevToolsVite.plugin({ overlay: { position: "BottomRight" } }),
    // The located places for the dev map (src/dev/), served in `vite dev` only.
    devPlaces(),
  ],
  server: {
    proxy: {
      "/api": {
        target: `http://localhost:${API_PORT}`,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
