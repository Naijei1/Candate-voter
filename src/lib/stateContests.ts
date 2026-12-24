import { expectedRaceById, federalRaceIds, type Race, type StateConfig } from "./model";

export function expectedContests(state: StateConfig): Race[] {
  return federalRaceIds(state).flatMap((raceId) => {
    const race = expectedRaceById(raceId);
    return race ? [race] : [];
  });
}
