import facts from "../../data/state-facts.json";
import { stateName } from "./states";

const SINGLE_SEAT_POSTALS = new Set(["AK", "AS", "DC", "DE", "GU", "MP", "ND", "PR", "SD", "VI", "VT", "WY"]);

export const HOUSE_SEATS: Record<string, number> = Object.fromEntries(Object.entries(facts).map(([code, row]) => [code, row.seats]));

export const HOUSE_SEATS_TOTAL = 435;

export function houseDistrictCodes(state: string): string[] { const seats = HOUSE_SEATS[state]; if (seats == null || seats < 1) return []; if (seats === 1) return ["00"]; const codes: string[] = []; for (let district = 1; district <= seats; district += 1) {
    codes.push(String(district).padStart(2, "0")); } return codes; }

export function isListedHouseDistrict(state: string | null | undefined, district: string | null | undefined): boolean { if (!state || !district) return false; if (houseDistrictCodes(state).includes(district)) return true; return isSingleSeat(state) && district === "00"; }

const HOUSE_RACE_ID = /^(\d{4})-house-([A-Z]{2})-(\d{2})$/;

export function isSingleSeat(state: string | null | undefined): boolean { return state != null && SINGLE_SEAT_POSTALS.has(state); }

export function canonicalDistrict(state: string | null | undefined, district: string | null | undefined): string | null { if (!district) return district ?? null; if (isSingleSeat(state)) return "00"; return district; }

export function canonicalRaceId(raceId: string): string { const match = HOUSE_RACE_ID.exec(raceId); if (!match) return raceId; const district = canonicalDistrict(match[2], match[3]); return `${match[1]}-house-${match[2]}-${district}`; }

export function raceIdAliases(raceId: string): string[] {
  const canonical = canonicalRaceId(raceId);
  const match = HOUSE_RACE_ID.exec(canonical);
  if (!match || !isSingleSeat(match[2]) || match[3] !== "00") return [canonical];
  const legacy = `${match[1]}-house-${match[2]}-01`;
  return canonical === legacy ? [canonical] : [canonical, legacy];
}

function isBogusAtLargeDistrict(state: string | null | undefined, district: string | null | undefined): boolean { return districtCode(district) === "00" && !isSingleSeat(state); }

function isBogusAtLargeRaceId(raceId: string): boolean { const match = HOUSE_RACE_ID.exec(raceId); if (!match?.[2] || !match[3]) return false; return isBogusAtLargeDistrict(match[2], match[3]); }

export function isBogusAtLargeContest(race: { raceId?: string | null; office?: string | null; state?: string | null; district?: string | null; }): boolean { if (race.office != null && race.office !== "house") return false; if (race.raceId && isBogusAtLargeRaceId(race.raceId)) return true;
  return isBogusAtLargeDistrict(race.state, race.district); }

function districtCode(district: string | null | undefined): string | null { if (!district) return null; const trimmed = district.trim(); if (!/^\d{1,2}$/.test(trimmed)) return null; return trimmed.padStart(2, "0"); }

export function houseContestTitle(state: string, district: string): string { return `U.S. House, ${houseContestJurisdiction(state, district)}`; }

export function houseContestJurisdiction(state: string, district: string): string { const name = stateName(state); if (district === "00" && isSingleSeat(state)) return `${name} at-large`; if (district === "00") return name; return `${name} District ${Number(district)}`; }

export function contestFields(state: string, district: string | null) {
  const office = district === null ? "senate" : "house";
  const jurisdiction = district === null ? stateName(state) : houseContestJurisdiction(state, district);
  const title = `U.S. ${district === null ? "Senate" : "House"}, ${jurisdiction}`;
  return { office, state, district, title, jurisdiction } as const;
}
