import { signalRace } from "../data/candidate-signal";
import { filingScope, houseCoverageForRaces } from "../data/coverage";
import { raceCandidates, withCrossContestFilings } from "../data/cross-filings";
import { storedCycle, loadCandidateFilings, loadPublicCandidate, loadStoredRaces, filterRaces, loadCycleRaces } from "../data/read";
import { loadPublicCandidates, loadVisibleRace } from "../data/view";
import type { IngestWatermark, Race } from "../types";
import type { ApiDeps, ApiRepository } from "./deps";
import { isResourceId } from "./ids";
import { censusZipDistricts, ZipLookupError } from "../geo/zip-districts";
import { defineRoute } from "./define-route";
import { json } from "./http";
import { parseRaceListQuery, type RaceListQuery } from "./race-query";
import { zipLookupBody } from "./zip-lookup";
import { versioned, type CandidateResponse, type FilingsResponse, type FreshnessResponse, type RaceListResponse, type RaceResponse } from "./v1-types";
import { parseZipLookupQuery } from "./zip-query";

function notFound(): Response { return json({ error: "not_found" }, 404); }

function unavailable(): Response { return json({ error: "unavailable" }, 503); }

function pageRaces(races: readonly Race[], query: RaceListQuery): { races: Race[]; nextCursor: string | null } {
  const sorted = filterRaces(races, query).sort((a, b) => a.raceId.localeCompare(b.raceId));
  const cursor = query.cursor;
  const start = cursor ? sorted.findIndex((race) => race.raceId > cursor) : 0;
  if (cursor && start === -1) { return { races: [], nextCursor: null }; }
  const slice = sorted.slice(start, start + query.limit);
  const last = slice[slice.length - 1];
  const more = start + slice.length < sorted.length;
  return { races: slice, nextCursor: more && last ? last.raceId : null };
}

function resource(operation: string, load: (repo: ApiRepository, id: string) => Promise<unknown>) {
  return (request: Request, id: string, deps: ApiDeps) => defineRoute({ operation, auth: "apiKey", parse: () => ({ ok: true, query: id }),
    run: async () => isResourceId(id) ? load(deps.repository(), id) : notFound() })(request, deps);
}

export const getRaces = defineRoute({
  auth: "apiKey", operation: "listRacesByCycle", parse: (url, deps) => parseRaceListQuery(url, deps.env, deps.now ?? new Date()),
  async run({ deps, query }) {
    const repo = deps.repository();
    const listed = (await Promise.all(query.cycles.map((cycle) => loadCycleRaces(repo, cycle)))).flat();
    const page = pageRaces(listed, query);
    const coverage = await raceCoverage(repo, listed, query.cycles, query.state);
    return versioned<Omit<RaceListResponse, "version">>({ cycles: query.cycles, ...page, ...coverage });
  }
});

export const getRace = resource("getRace", async (repo, raceId) => {
  const race = await loadVisibleRace(repo, raceId);
  if (!race) return notFound();
  const candidates = await raceCandidates(repo, race);
  const signaled = signalRace(race);
  const { cycle } = race;
  const rows = cycle == null ? [] : await storedCycle(repo, cycle);
  const coverage = await raceCoverage(repo, rows, cycle == null ? [] : [cycle], race.state);
  return versioned<Omit<RaceResponse, "version">>({ race: signaled, candidates, ...coverage });
});

export const getCandidate = resource("getCandidate", async (repo, id) => await loadCandidateWithRace(repo, id) ?? notFound());
export const getCandidateFilings = resource("listFilingsForCandidate", async (repo, candidateId) => {
  const presented = await loadPublicCandidate(repo, candidateId);
  if (!presented) return notFound();
  const filings = await loadCandidateFilings(repo, candidateId);
  return versioned<Omit<FilingsResponse, "version">>({ candidate: presented, filings });
});

export const getZipLookup = defineRoute({
  auth: "apiKey", operation: "lookupZip", parse: parseZipLookupQuery, invalid: zipBadRequest,
  async run({ deps, query }) {
    const lookup = deps.lookupZip ?? censusZipDistricts;
    let hit;
    try {
      hit = await lookup(query.zip);
    } catch (error) {
      logZipLookup(error);
      return isZipTimeout(error) ? zipTimeout() : unavailable();
    }
    if (!hit) {
      return json({ error: "not_found", message: "No congressional district is published for that ZIP", code: "zip_not_found" }, 404);
    }

    const races = await loadStoredRaces(deps.repository(), [query.year]);
    return zipLookupBody({ ...query, hit, races });
  }
});

export const getFreshness = defineRoute({
  auth: "apiKey", operation: "getWatermark", parse: () => ({ ok: true, query: null }),
  async run({ deps }) {
    return freshnessBody(await deps.repository().getWatermark());
  }
});

async function loadCandidateWithRace(repo: ApiRepository, candidateId: string): Promise<CandidateResponse | null> {
  const presented = await loadPublicCandidate(repo, candidateId);
  if (!presented) return null;
  const race = await loadVisibleRace(repo, presented.raceId);
  const listed = race ? await loadPublicCandidates(repo, race.raceId) : [];
  const group = listed.find((row) => row.candidateId === presented.candidateId ||
        row.alternateFilings.some((alternate) => alternate.candidateId === presented.candidateId)) ?? presented;
  const linked = race ? await withCrossContestFilings(repo, [group], race) : [group];
  const person = linked[0] ?? group;
  return versioned({ candidate: { ...presented, filings: person.filings, writeIn: person.writeIn, multiFiling: person.multiFiling },
    race: race ? signalRace(race) : null });
}

function freshnessBody(watermark: IngestWatermark | null): FreshnessResponse { return versioned({ watermark, ...filingScope,
    refreshedAt: watermark?.updatedAt ?? null }); }

function zipBadRequest(message: string): Response {
  const invalidZip = /zip must be a 5-digit/i.test(message);
  return json({ error: "bad_request", message, ...(invalidZip ? { code: "invalid_zip" } : {}) }, 400);
}

function zipTimeout(): Response {
  return json({ error: "unavailable", message: "ZIP lookup did not finish in time.", code: "timeout" }, 503);
}

function isZipTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (error.name === "AbortError" || error.name === "TimeoutError" || (error instanceof ZipLookupError && /timed out/i.test(error.message)));
}

function logZipLookup(error: unknown): void {
  const name = error instanceof ZipLookupError || error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`ZIP lookup failed: ${name}: ${message}`);
}

async function raceCoverage(repo: ApiRepository, rows: Race[], cycles: readonly number[], state: string | null) {
  const refreshedAt = (await repo.getWatermark())?.updatedAt ?? null;
  return { refreshedAt, coverage: { ...filingScope, refreshedAt, house: houseCoverageForRaces(rows, cycles, state) } };
}
