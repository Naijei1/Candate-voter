import { memoizeRead } from "../cache/memo";
import { cache } from "react";
import { signalRace } from "./candidate-signal";
import { raceMatchesCycle } from "./cycles";
import { appendExpectedRaces, type ExpectedRaceFilter } from "./expected-races";
import { collapseIdenticalFilings } from "./filings";
import { createDynamoRepository, type VoterRepository } from "./repository";
import { cleanCandidate, loadVisibleRace, presentCandidate, visibleRaces } from "./view";
import type { Filing, Race } from "../types";

export { racesByOffice } from "../races";

export function logReadError(operation: string, error: unknown): void { const name = error instanceof Error ? error.name : "Error"; const message = error instanceof Error ? error.message : "unknown error"; console.error(`DynamoDB ${operation} failed: ${name}: ${message}`); }

export const readRacePartition = memoizeRead((cycle: number) => createDynamoRepository().listRacesByCycle(cycle), (error) => logReadError("listRacesByCycle", error));

export async function listRacesForCycles(repo: Pick<VoterRepository, "listRacesByCycle">, cycles: readonly number[]): Promise<Array<{ cycle: number; races: Race[] }>> { const groups = await Promise.all(cycles.map(async (cycle) => ({ cycle, races: await loadCycleRaces(repo, cycle) })));
  return groups.filter((group) => group.races.length > 0); }

type RaceReader = Pick<VoterRepository, "listRacesByCycle">;

export async function loadStoredRaces(repo: RaceReader, cycles: readonly number[]) { const groups = await Promise.all(cycles.map(year => repo.listRacesByCycle(year))); return visibleRaces(groups.flat()); }

export function filterRaces(races: readonly Race[], { state, office }: ExpectedRaceFilter) { return races.filter(race => (!state || race.state === state) && (!office || race.office === office)); }

export async function loadPublicCandidate(repo: Pick<VoterRepository, "getCandidate">, id: string) { const candidate = await repo.getCandidate(id); return candidate ? presentCandidate(candidate) : null; }

export async function storedCycle(repo: RaceReader, cycle: number) { return (await loadStoredRaces(repo, [cycle])).filter(row => raceMatchesCycle(row, cycle)); }

export async function loadCycleRaces(repo: Pick<VoterRepository, "listRacesByCycle">, cycle: number): Promise<Race[]> { const stored = await storedCycle(repo, cycle); return appendExpectedRaces(stored, [cycle]).map(signalRace); }

export const readRace = cache((raceId: string) => loadVisibleRace(createDynamoRepository(), raceId));

export async function loadCleanCandidate(repo: Pick<VoterRepository, "getCandidate">, candidateId: string) { const candidate = await repo.getCandidate(candidateId); return candidate ? cleanCandidate(candidate) : null; }

export const readCandidate = cache((candidateId: string) => loadCleanCandidate(createDynamoRepository(), candidateId));

export const readWatermark = cache(() => createDynamoRepository().getWatermark());

export async function loadCandidateFilings(repo: Pick<VoterRepository, "listFilingsForCandidate">, candidateId: string) { return collapseIdenticalFilings(await repo.listFilingsForCandidate(candidateId)); }

export { sortCandidates } from "./view";

export async function loadRaceIndex(repo: Pick<VoterRepository, "listRacesByCycle">, cycles: readonly number[], filter: ExpectedRaceFilter) { const rows = await loadStoredRaces(repo, cycles); return filterRaces(appendExpectedRaces(rows, cycles, filter), filter); }

export function sortFilings(filings: readonly Filing[]): Filing[] { return [...filings].sort((a, b) => { const byLoad = (b.fecLoadTimestamp ?? "").localeCompare(a.fecLoadTimestamp ?? ""); if (byLoad !== 0) return byLoad; return b.filingId.localeCompare(a.filingId); }); }
