import { FIPS_TO_POSTAL } from "./geo";
import { houseDistrictCodes, isStateCode, type StateCode } from "./model";

export type PointResult =
  | { ok: true; state: StateCode; district: string | null }
  | { ok: false; reason: "outside" | "unavailable" };

type Geographies = Record<string, Array<Record<string, unknown>>>;

export function validPoint(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

function districtCode(value: unknown): string {
  const raw = String(value ?? "").trim();
  return /^\d{1,2}$/.test(raw) ? raw.padStart(2, "0") : raw;
}

export function pointPlace(layers: Geographies | undefined): PointResult {
  if (!layers) return { ok: false, reason: "unavailable" };
  const match = Object.entries(layers).find(([name]) => /congressional district/i.test(name));
  const row = match?.[1]?.[0];
  const state = row ? FIPS_TO_POSTAL[String(row.STATE)] : undefined;
  if (!row || !state || !isStateCode(state)) return { ok: false, reason: "outside" };
  const code = districtCode(row.CD120);
  return { ok: true, state, district: houseDistrictCodes(state).includes(code) ? code : null };
}
