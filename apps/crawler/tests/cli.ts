import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { SOURCE_ORIGIN, type SourceUrl } from "@tuttemuj/schema";
import { Schema } from "effect";

export const url = (path: string): SourceUrl => `${SOURCE_ORIGIN}${path}`;

export type CliResult = { code: number; stdout: string; stderr: string };

/**
 * A temporary folder with its own `data/` and `cache/`, and a way to run the crawler's commands on
 * it, as `pnpm --filter @tuttemuj/crawler <command>` does. Each command runs in its own process.
 * `tests/local-fetch.ts` is preloaded, so a command can only reach the local test site (if any).
 */
export async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "crawler-e2e-"));
  const dataDir = join(dir, "data");
  const cacheDir = join(dir, "cache");
  const path = (rel: string) => join(dir, rel);

  const run = async (
    script: string,
    args: string[] = [],
    env: Record<string, string> = {},
  ): Promise<CliResult> => {
    try {
      const { stdout, stderr } = await promisify(execFile)(
        process.execPath,
        ["--import", "tsx", "--import", "./tests/local-fetch.ts", `src/cli/${script}.ts`, ...args],
        {
          cwd: fileURLToPath(new URL("..", import.meta.url)),
          // The site-fetch lock lives in the fixture, never in ~/.cache/tuttemuj (#285).
          env: {
            PATH: process.env.PATH,
            DATA_DIR: dataDir,
            CACHE_DIR: cacheDir,
            SITE_FETCH_LOCK: join(dir, "site-fetch.lock"),
            ...env,
          },
        },
      );
      return { code: 0, stdout, stderr };
    } catch (err) {
      const e = err as { code?: number; stdout?: string; stderr?: string };
      return { code: e.code ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" };
    }
  };

  /** Write a file under the fixture folder, e.g. a cached page in `cache/pages/…`. */
  const writeText = async (rel: string, text: string) => {
    await mkdir(dirname(path(rel)), { recursive: true });
    await writeFile(path(rel), text);
  };
  /** Write a JSON file under the fixture folder, e.g. `data/sources/manual-places.json`. */
  const write = (rel: string, value: unknown) =>
    writeText(rel, `${JSON.stringify(value, null, 2)}\n`);

  /** Read a JSON file a command wrote and validate it, as every I/O boundary does. */
  // `ConstraintDecoder<unknown>` means "any schema that decodes without services", so the type
  // of the result follows the schema passed in (like `z.infer`).
  const read = async <S extends Schema.ConstraintDecoder<unknown>>(
    rel: string,
    schema: S,
  ): Promise<S["Type"]> =>
    Schema.decodeUnknownSync(schema)(JSON.parse(await readFile(path(rel), "utf8")));

  return {
    dir,
    dataDir,
    cacheDir,
    path,
    run,
    write,
    writeText,
    read,
    close: () => rm(dir, { recursive: true, force: true }),
  };
}
