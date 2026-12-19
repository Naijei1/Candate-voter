import { parseCycle } from "../data/cycles";

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

export function queryFields<K extends string>(url: URL, keys: K[], trim = false): Parsed<Record<K, string | null>> {
  const fields = {} as Record<K, string | null>;
  for (const key of keys) {
    const values = url.searchParams.getAll(key);
    if (values.length > 1) return { ok: false, message: `${key} must be a single value` };
    fields[key] = trim ? values[0]?.trim() || null : values[0] ?? null;
  }
  return { ok: true, value: fields };
}

export function queryYear(fields: Record<"year" | "cycle", string | null>, first: "year" | "cycle"): Parsed<number | null> {
  let selected: number | null = null;
  for (const key of [first, first === "year" ? "cycle" : "year"] as const) {
    const value = fields[key];
    if (value == null) continue;
    const year = parseCycle(value);
    if (year == null) return { ok: false, message: `${key} must be an integer from 1980 to 2100` };
    if (selected != null && selected !== year) return { ok: false, message: "year and cycle must match" };
    selected = year;
  }
  return { ok: true, value: selected };
}
