import type { FederalOffice, Race } from "../types";
import { buildRaceId, fecContestSearchUrl } from "../finance/map-form2";
import { HOUSE_SEATS, canonicalRaceId, contestFields, houseDistrictCodes, isListedHouseDistrict } from "./at-large";
import { parseCycle, senateSeatUp } from "./cycles";

const HOUSE_ID = /^(\d{4})-house-([A-Z]{2})-(\d{2})$/;
const SENATE_ID = /^(\d{4})-senate-([A-Z]{2})$/;

export type ExpectedRaceFilter = { state?: string | null; office?: FederalOffice | null; };

export function appendExpectedRaces(races: readonly Race[], cycles: readonly number[], filter: ExpectedRaceFilter = {}): Race[] {
  const byId = new Map<string, Race>();
  for (const race of races) {
    const raceId = canonicalRaceId(race.raceId);
    if (!listedHouseId(raceId)) continue;
    const current = byId.get(raceId);
    if (!current || (current.empty === true && race.empty !== true)) byId.set(raceId, race);
  }

  function add(cycle: number, state: string, district: string | null) {
    const raceId = buildRaceId({ cycle, state, district, office: district === null ? "senate" : "house" });
    if (!byId.has(raceId)) byId.set(raceId, contestStub(cycle, state, district));
  }

  const office = filter.office ?? null;
  if (office !== "president") {
    const states = filter.state ? [filter.state] : Object.keys(HOUSE_SEATS).sort();
    for (const cycle of cycles) {
      if (!onHouseBallot(cycle)) continue;
      for (const state of states) {
        if (HOUSE_SEATS[state] == null) continue;
        if (office == null || office === "house") {
          for (const district of houseDistrictCodes(state)) add(cycle, state, district);
        }
        if ((office == null || office === "senate") && senateSeatUp(state, cycle)) add(cycle, state, null);
      }
    }
  }

  return [...byId.values()].sort((a, b) => a.raceId.localeCompare(b.raceId));
}

export function expectedRaceById(raceId: string): Race | null {
  const canonical = canonicalRaceId(raceId);
  const house = HOUSE_ID.exec(canonical);
  if (house) {
    const [, year, state, district] = house;
    if (!onHouseBallot(Number(year)) || !houseDistrictCodes(state).includes(district)) return null;
    return contestStub(Number(year), state, district);
  }
  const senate = SENATE_ID.exec(canonical);
  if (!senate) return null;
  const [, year, state] = senate;
  const cycle = Number(year);
  const specialElection = state === "OH" && cycle === 2026;
  return specialElection || senateSeatUp(state, cycle) ? contestStub(cycle, state) : null;
}

function listedHouseId(raceId: string): boolean { const house = HOUSE_ID.exec(raceId); if (!house?.[2] || !house[3]) return true; return isListedHouseDistrict(house[2], house[3]); }

function onHouseBallot(cycle: number): boolean { return parseCycle(String(cycle)) != null && cycle % 2 === 0; }

function contestStub(cycle: number, state: string, district: string | null = null): Race { const contest = { cycle, ...contestFields(state, district) }; return { raceId: buildRaceId(contest), ...contest, sourceUrl: fecContestSearchUrl(contest), updatedAt: null, empty: true }; }
