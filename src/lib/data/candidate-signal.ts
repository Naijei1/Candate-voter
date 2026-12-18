import type { Race } from "../types";

type CandidateSignal = Pick<Race, "empty"> & {
  hasCandidates?: boolean;
  candidates?: readonly unknown[] | null;
};

export function raceHasCandidates(race: CandidateSignal | null | undefined): boolean {
  if (!race) return false;
  if (race.hasCandidates === false) return false;
  if (race.empty === true) return false;
  if (Array.isArray(race.candidates) && race.candidates.length === 0) return false;
  return true;
}

export function isEmptyRace(race: CandidateSignal): boolean {
  return !raceHasCandidates(race);
}

export function signalRace<T extends Race>(race: T): T {
  if (raceHasCandidates(race)) return { ...race, hasCandidates: true };
  return { ...race, empty: true, hasCandidates: false };
}
