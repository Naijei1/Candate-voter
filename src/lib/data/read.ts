import { memoizeRead } from "../cache/memo";
import { cache } from "react";
import { signalRace } from "./candidate-signal";
import { raceMatchesCycle } from "./cycle-match";
import { appendExpectedRaces } from "./expected-races";
import { collapseIdenticalFilings } from "./filings";
import { createDynamoRepository, type VoterRepository } from "./repository";
import { cleanCandidate, loadVisibleRace, visibleRaces } from "./view";
import type { Candidate, Filing, IngestWatermark, Race } from "../types";

export { racesByOffice } from "../races";

export function logReadError(operation: string, error: unknown): void {
  const name = error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`DynamoDB ${operation} failed: ${name}: ${message}`);
}

export const readRacePartition = memoizeRead(
  (cycle: number) => createDynamoRepository().listRacesByCycle(cycle),
  (error) => logReadError("listRacesByCycle", error),
);

export async function listRacesForCycles(
  repo: Pick<VoterRepository, "listRacesByCycle">,
  cycles: readonly number[],
): Promise<Array<{ cycle: number; races: Race[] }>> {
  const groups = await Promise.all(cycles.map(async (cycle) => ({
    cycle,
    races: await loadCycleRaces(repo, cycle),
  })));
  return groups.filter((group) => group.races.length > 0);
}

export async function loadCycleRaces(
  repo: Pick<VoterRepository, "listRacesByCycle">,
  cycle: number,
): Promise<Race[]> {
  const stored = visibleRaces(await repo.listRacesByCycle(cycle)).filter(
    (race) => raceMatchesCycle(race, cycle),
  );
  return appendExpectedRaces(stored, [cycle]).map(signalRace);
}

export const readRace = cache(async (raceId: string): Promise<Race | null> => {
  return loadVisibleRace(createDynamoRepository(), raceId);
});

export async function loadCleanCandidate(repo: Pick<VoterRepository, "getCandidate">, candidateId: string) {
  const candidate = await repo.getCandidate(candidateId);
  return candidate ? cleanCandidate(candidate) : null;
}

export const readCandidate = cache((candidateId: string) => loadCleanCandidate(createDynamoRepository(), candidateId));

export const readWatermark = cache(
  async (): Promise<IngestWatermark | null> => {
    return createDynamoRepository().getWatermark();
  },
);

export async function loadCandidateFilings(repo: Pick<VoterRepository, "listFilingsForCandidate">, candidateId: string) {
  return collapseIdenticalFilings(await repo.listFilingsForCandidate(candidateId));
}

export function sortCandidates(candidates: readonly Candidate[]): Candidate[] {
  return [...candidates].sort((a, b) => {
    const byName = a.displayName.localeCompare(b.displayName, "en");
    if (byName !== 0) return byName;
    return a.candidateId.localeCompare(b.candidateId);
  });
}

export function sortFilings(filings: readonly Filing[]): Filing[] {
  return [...filings].sort((a, b) => {
    const byLoad = (b.fecLoadTimestamp ?? "").localeCompare(a.fecLoadTimestamp ?? "");
    if (byLoad !== 0) return byLoad;
    return b.filingId.localeCompare(a.filingId);
  });
}
