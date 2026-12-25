/**
 * Fails if a server secret reached the web app's build: `pnpm check:web-secrets` after
 * `pnpm --filter @tuttemuj/web build` (Vercel's build command and CI run both).
 * It looks for the secret names, any Supabase secret key, and the values set in this environment.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIST = new URL("../apps/web/dist/", import.meta.url).pathname;
const NAMES = ["SUPABASE_SECRET_KEY", "SUPABASE_URL"];

const needles = [
  ...NAMES.map((name) => ({ label: `name ${name}`, text: name })),
  // Supabase secret keys start with this prefix, whatever the value in this environment is.
  { label: "a Supabase secret key (sb_secret_…)", text: "sb_secret_" },
  ...NAMES.flatMap((name) => {
    const value = process.env[name];
    return value ? [{ label: `value of ${name}`, text: value }] : [];
  }),
];

const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));
if (files.length === 0) throw new Error(`${DIST} is empty: build the web app first.`);

const leaks = files.flatMap((file) => {
  const text = readFileSync(file, "latin1");
  return needles.filter((n) => text.includes(n.text)).map((n) => `${file}: ${n.label}`);
});

if (leaks.length > 0) {
  console.error(`Server secrets found in the web build:\n${leaks.join("\n")}`);
  process.exit(1);
}
console.log(`No server secrets in ${files.length} files of apps/web/dist.`);
