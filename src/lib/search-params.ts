export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Flatten Next.js searchParams into a string record (first value wins, empty strings dropped). */
export async function readParams(sp: SearchParams): Promise<Record<string, string>> {
  const raw = await sp;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val !== undefined && val !== "") out[k] = val;
  }
  return out;
}
