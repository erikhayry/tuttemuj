import { defineConfig } from "vite";

// Local only: a static page over data/grid.json.
export default defineConfig({
  server: { host: "localhost", port: 5180 },
});
