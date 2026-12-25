import type { SupabaseClient } from "@supabase/supabase-js";

// Deletes rows with a two-column key many per request. The filter goes in the URL, so a request is
// filled up to a length the API gateway accepts, not to a fixed number of rows: names and URLs vary.
const MAX_FILTER = 6000;

/** A value inside a PostgREST `or` filter: quoted, so commas, dots and brackets are plain text. */
const quote = (value: unknown) =>
  `"${String(value).replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

/** Delete the rows of `table` whose key (`a`, `b`) is one of `rows`, and nothing else. */
export async function deletePairs(
  db: SupabaseClient,
  table: string,
  a: string,
  b: string,
  rows: readonly Record<string, unknown>[],
) {
  const send = async (filters: string[]) => {
    const { error } = await db.from(table).delete().or(filters.join(","));
    if (error) throw new Error(`delete ${table}: ${error.message}`);
  };
  let filters: string[] = [];
  let length = 0;
  for (const row of rows) {
    const filter = `and(${a}.eq.${quote(row[a])},${b}.eq.${quote(row[b])})`;
    const size = encodeURIComponent(`${filter},`).length;
    if (filters.length > 0 && length + size > MAX_FILTER) {
      await send(filters);
      filters = [];
      length = 0;
    }
    filters.push(filter);
    length += size;
  }
  if (filters.length > 0) await send(filters);
}
