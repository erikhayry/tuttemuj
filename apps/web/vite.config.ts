import { foldkit } from "@foldkit/vite-plugin";
import { defineConfig } from "vite";

// In development the app calls `/api/...`, and Vite forwards it to the local Effect server
// (`pnpm --filter @tuttemuj/api dev:v1`), so the browser sees one origin and needs no CORS.
// The UI tests run their own API on another port, so they never reach a server that was already up.
const API_PORT = process.env.API_PORT ?? "8787";

// `vite preview` (the built app) uses the same proxy.
export default defineConfig({
  plugins: [foldkit()],
  server: {
    proxy: {
      "/api": {
        target: `http://localhost:${API_PORT}`,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
