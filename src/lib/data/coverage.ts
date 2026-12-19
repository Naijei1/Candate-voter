import type { Race } from "../types";
import { HOUSE_SEATS, HOUSE_SEATS_TOTAL, isBogusAtLargeContest } from "./at-large";
import { isEmptyRace, raceHasCandidates, signalRace } from "./candidate-signal";
import { raceMatchesCycle } from "./cycles";
import { visibleRaces } from "./view";

export { isEmptyRace, raceHasCandidates, signalRace };

export const FORM2_SCOPE = "fec-efile-form2" as const;

export const FORM2_SCOPE_NOTE =
  "Counts are FEC Form 2 electronic filings stored so far, not a full ballot or a certified candidate list.";

export const filingScope = {
  scope: FORM2_SCOPE,
  filingsSoFarOnly: true,
  scopeNote: FORM2_SCOPE_NOTE,
} as const;

export type HouseCoverageRow = {
  cycle: number;
  state: string | null;
  districtsWithFilings: number;
  districtsTotal: number;
};

export function houseCoverageForRaces(
  races: readonly Race[],
  cycles: readonly number[],
  state: string | null,
): HouseCoverageRow[] {
  const visible = visibleRaces(races);
  const rows: HouseCoverageRow[] = [];
  for (const cycle of cycles) {
    const house = visible.filter(
      (race) =>
        race.office === "house" && raceMatchesCycle(race, cycle) && race.state && raceHasCandidates(race) &&
        !isBogusAtLargeContest(race),
    );
    if (state) {
      rows.push({
        cycle,
        state,
        districtsWithFilings: house.filter((race) => race.state === state).length,
        districtsTotal: HOUSE_SEATS[state] ?? 0,
      });
      continue;
    }
    const byState = new Map<string, number>();
    for (const race of house) {
      if (!race.state || HOUSE_SEATS[race.state] == null) continue;
      byState.set(race.state, (byState.get(race.state) ?? 0) + 1);
    }
    let filed = 0;
    for (const count of byState.values()) filed += count;
    rows.push({ cycle, state: null, districtsWithFilings: filed, districtsTotal: HOUSE_SEATS_TOTAL });
    for (const postal of [...byState.keys()].sort()) {
      rows.push({
        cycle,
        state: postal,
        districtsWithFilings: byState.get(postal) ?? 0,
        districtsTotal: HOUSE_SEATS[postal] ?? 0,
      });
    }
  }
  return rows;
}
