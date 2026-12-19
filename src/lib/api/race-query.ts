import { queryFields, queryYear } from "./query";
import { isResourceId } from "./ids";
import { cyclesFromEnv } from "../data/cycles";
import { isPostalState } from "../data/states";
import type { FederalOffice } from "../types";

export type RaceListQuery = {
  cycles: number[];
  state: string | null;
  office: FederalOffice | null;
  limit: number;
  cursor: string | null;
};

export type RaceQueryResult =
  | { ok: true; query: RaceListQuery }
  | { ok: false; message: string };

export function parseRaceListQuery(
  url: URL,
  env: Record<string, string | undefined>,
  now: Date = new Date(),
): RaceQueryResult {
  const parsed = queryFields(url, ["cycle", "year", "state", "office", "limit", "cursor"]);
  if (!parsed.ok) return parsed;
  const year = queryYear(parsed.value, "cycle");
  if (!year.ok) return year;
  const cycles = year.value == null ? cyclesFromEnv(env, now) : [year.value];
  const state = parsed.value.state?.trim().toUpperCase() ?? null;
  if (state != null && !isPostalState(state)) {
    return { ok: false, message: "state must be a two-letter postal code" };
  }
  const office = parsed.value.office?.trim().toLowerCase() ?? null;
  if (office != null && office !== "president" && office !== "senate" && office !== "house") {
    return { ok: false, message: "office must be president, senate, or house" };
  }
  const size = parsed.value.limit?.trim() ?? "100";
  const limit = Number(size);
  if (!/^\d+$/.test(size) || limit < 1 || limit > 100) {
    return { ok: false, message: "limit must be an integer from 1 to 100" };
  }
  const cursor = parsed.value.cursor?.trim() ?? null;
  if (cursor != null && !isResourceId(cursor)) return { ok: false, message: "cursor is invalid" };
  return { ok: true, query: { cycles, state, office, limit, cursor } };
}
