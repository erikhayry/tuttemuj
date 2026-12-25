import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { localDbEnv } from "../../../api/tests/local-db.ts";

// Runs the UI property tests (docs/testing.md): builds the test build of the app
// (`--mode bombadil`: position from the address, a pixel instead of the site's images), starts
// the v1 API on the local test database and `vite preview`, then lets Bombadil loose on it.
// Usage: `pnpm --filter @tuttemuj/web test:bombadil [time limit, default 1m]`.
// Exit code 2 means a property failed; the trace is in `bombadil-results/`.

const WEB_PORT = 5274;
const API_PORT = 8789;
/** Torget, where the seeded test data has something for most buttons. */
const START = `http://localhost:${WEB_PORT}/?lat=63.522438&lng=22.528594`;
const timeLimit = process.argv[2] ?? "1m";

const web = fileURLToPath(new URL("../..", import.meta.url));
const api = fileURLToPath(new URL("../../../api", import.meta.url));
const results = `${web}bombadil-results`;
/** Its own build folder, so it never swaps the normal build under the Playwright tests. */
const OUT_DIR = "dist-bombadil";

// The binaries themselves, not `pnpm exec`, so that stopping one really stops it.
const VITE = `${web}node_modules/.bin/vite`;
const BOMBADIL = `${web}node_modules/.bin/bombadil`;

const children: ChildProcess[] = [];
const start = (command: string, args: string[], cwd: string, env: Record<string, string>) => {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: "inherit" });
  children.push(child);
  return child;
};
const stopAll = () => {
  for (const child of children) child.kill();
};

const waitFor = async (url: string, seconds: number) => {
  for (let i = 0; i < seconds * 2; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${url} did not start within ${seconds} s`);
};

const exitCode = (child: ChildProcess) =>
  new Promise<number>((resolve) => child.on("exit", (code) => resolve(code ?? 1)));

try {
  // Ports of their own, so they never meet a running dev server or the Playwright tests.
  start("node", ["--import", "tsx", "src/v1/server.ts"], api, {
    ...localDbEnv(),
    PORT: String(API_PORT),
  });
  // The game files (badges, gems, places) the app fetches from public/game/.
  const gameData = start("node", ["--import", "tsx", "scripts/game-data.ts"], web, {});
  if ((await exitCode(gameData)) !== 0) throw new Error("game data failed");
  const build = start(VITE, ["build", "--mode", "bombadil", "--outDir", OUT_DIR], web, {});
  if ((await exitCode(build)) !== 0) throw new Error("test build failed");
  start(VITE, ["preview", "--outDir", OUT_DIR, "--port", String(WEB_PORT), "--strictPort"], web, {
    API_PORT: String(API_PORT),
  });
  await waitFor(`http://localhost:${API_PORT}/health`, 30);
  await waitFor(`http://localhost:${WEB_PORT}`, 30);

  rmSync(results, { recursive: true, force: true });
  mkdirSync(results);
  const bombadil = start(
    BOMBADIL,
    [
      "browser",
      "test",
      "--headless",
      // GitHub's runners do not allow Chrome's sandbox; the app under test is our own.
      ...(process.env.CI ? ["--no-sandbox"] : []),
      // Allow location (the test build reads the position from the address) and a phone screen.
      "--chrome-grant-permissions",
      "geolocation",
      "--width",
      "412",
      "--height",
      "915",
      "--exit-on-violation",
      "--time-limit",
      timeLimit,
      "--output-path",
      `${results}/trace.bin`,
      START,
      "tests/bombadil/spec.ts",
    ],
    web,
    {},
  );
  process.exitCode = await exitCode(bombadil);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  stopAll();
  process.exit();
}
