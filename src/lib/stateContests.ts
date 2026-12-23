import { expectedRaceById, federalRaceIds, type Race, type StateConfig } from "./model";

export function expectedContests(state: StateConfig): Race[] {
  return federalRaceIds(state).flatMap((raceId) => {
    const race = expectedRaceById(raceId);
    return race ? [race] : [];
  });
}

export function fecStateSearchUrl(state: Pick<StateConfig, "code" | "cycle">): string {
  const url = new URL("https://www.fec.gov/data/candidates/");
  url.searchParams.set("election_year", String(state.cycle));
  url.searchParams.set("state", state.code);
  return url.toString();
}
