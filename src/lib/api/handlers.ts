import { signalRace } from "../data/candidate-signal";
import {
  FORM2_SCOPE,
  FORM2_SCOPE_NOTE,
  houseCoverageForRaces,
} from "../data/coverage";
import { withCrossContestFilings } from "../data/cross-filings";
import { raceMatchesCycle } from "../data/cycle-match";
import { loadCandidateFilings, loadCleanCandidate, loadCycleRaces, logReadError } from "../data/read";
import {
  loadPublicCandidates,
  loadVisibleRace,
  presentCandidate,
  visibleRaces,
} from "../data/view";
import type { IngestWatermark, Race } from "../types";
import type { ApiDeps, ApiRepository } from "./deps";
import { isResourceId } from "./ids";
import { censusZipDistricts, ZipLookupError } from "../geo/zip-districts";
import { json, rejectUnauthorized } from "./http";
import { parseRaceListQuery, type RaceListQuery } from "./race-query";
import { zipLookupBody } from "./zip-lookup";
import { versioned, type CandidateResponse, type FilingsResponse, type FreshnessResponse, type RaceListResponse, type RaceResponse } from "./v1-types";
import { parseZipLookupQuery } from "./zip-query";

function notFound(): Response {
  return json({ error: "not_found" }, 404);
}

function unavailable(): Response {
  return json({ error: "unavailable" }, 503);
}

function pageRaces(
  races: readonly Race[],
  query: RaceListQuery,
): { races: Race[]; nextCursor: string | null } {
  const filtered = races.filter((race) => {
    if (query.state && race.state !== query.state) return false;
    if (query.office && race.office !== query.office) return false;
    return true;
  });
  const sorted = [...filtered].sort((a, b) => a.raceId.localeCompare(b.raceId));
  const cursor = query.cursor;
  const start = cursor ? sorted.findIndex((race) => race.raceId > cursor) : 0;
  if (cursor && start === -1) {
    return { races: [], nextCursor: null };
  }
  const slice = sorted.slice(start, start + query.limit);
  const last = slice[slice.length - 1];
  const more = start + slice.length < sorted.length;
  return {
    races: slice,
    nextCursor: more && last ? last.raceId : null,
  };
}

export async function getRaces(request: Request, deps: ApiDeps): Promise<Response> {
  const denied = rejectUnauthorized(request, deps.env);
  if (denied) return denied;

  const parsed = parseRaceListQuery(
    new URL(request.url),
    deps.env,
    deps.now ?? new Date(),
  );
  if (!parsed.ok) return json({ error: "bad_request", message: parsed.message }, 400);

  try {
    const repo = deps.repository();
    const listed = (await Promise.all(parsed.query.cycles.map((cycle) => loadCycleRaces(repo, cycle)))).flat();
    const page = pageRaces(listed, parsed.query);
    const refreshedAt = await refreshedAtFrom(repo);
    return json(versioned<Omit<RaceListResponse, "version">>({
      cycles: parsed.query.cycles,
      races: page.races,
      nextCursor: page.nextCursor,
      refreshedAt,
      coverage: {
        scope: FORM2_SCOPE,
        filingsSoFarOnly: true,
        scopeNote: FORM2_SCOPE_NOTE,
        refreshedAt,
        house: houseCoverageForRaces(
          listed,
          parsed.query.cycles,
          parsed.query.state,
        ),
      },
    }));
  } catch (error) {
    logReadError("listRacesByCycle", error);
    return unavailable();
  }
}

export async function getRace(
  request: Request,
  raceId: string,
  deps: ApiDeps,
): Promise<Response> {
  const denied = rejectUnauthorized(request, deps.env);
  if (denied) return denied;
  if (!isResourceId(raceId)) return notFound();

  try {
    const repo = deps.repository();
    const race = await loadVisibleRace(repo, raceId);
    if (!race) return notFound();
    const candidates = await withCrossContestFilings(
      repo,
      await loadPublicCandidates(repo, race.raceId),
      race,
    );
    const signaled = signalRace(race);
    const cycleRaces =
      race.cycle == null
        ? []
        : visibleRaces(await repo.listRacesByCycle(race.cycle)).filter((item) =>
            race.cycle == null ? false : raceMatchesCycle(item, race.cycle),
          );
    const refreshedAt = await refreshedAtFrom(repo);
    return json(versioned<Omit<RaceResponse, "version">>({
      race: signaled,
      candidates,
      refreshedAt,
      coverage: {
        scope: FORM2_SCOPE,
        filingsSoFarOnly: true,
        scopeNote: FORM2_SCOPE_NOTE,
        refreshedAt,
        house: houseCoverageForRaces(
          cycleRaces,
          race.cycle == null ? [] : [race.cycle],
          race.state,
        ),
      },
    }));
  } catch (error) {
    logReadError("getRace", error);
    return unavailable();
  }
}

export async function getCandidate(
  request: Request,
  candidateId: string,
  deps: ApiDeps,
): Promise<Response> {
  const denied = rejectUnauthorized(request, deps.env);
  if (denied) return denied;
  if (!isResourceId(candidateId)) return notFound();

  try {
    const loaded = await loadCandidateWithRace(deps.repository(), candidateId);
    if (!loaded) return notFound();
    return json(loaded);
  } catch (error) {
    logReadError("getCandidate", error);
    return unavailable();
  }
}

export async function getCandidateFilings(
  request: Request,
  candidateId: string,
  deps: ApiDeps,
): Promise<Response> {
  const denied = rejectUnauthorized(request, deps.env);
  if (denied) return denied;
  if (!isResourceId(candidateId)) return notFound();

  try {
    const repo = deps.repository();
    const candidate = await loadCleanCandidate(repo, candidateId);
    if (!candidate) return notFound();
    const presented = presentCandidate(candidate);
    if (!presented) return notFound();
    const filings = await loadCandidateFilings(repo, candidateId);
    return json(versioned<Omit<FilingsResponse, "version">>({ candidate: presented, filings }));
  } catch (error) {
    logReadError("listFilingsForCandidate", error);
    return unavailable();
  }
}

export async function getZipLookup(request: Request, deps: ApiDeps): Promise<Response> {
  const denied = rejectUnauthorized(request, deps.env);
  if (denied) return denied;

  const parsed = parseZipLookupQuery(new URL(request.url));
  if (!parsed.ok) return zipBadRequest(parsed.message);

  const lookup = deps.lookupZip ?? censusZipDistricts;
  let hit;
  try {
    hit = await lookup(parsed.query.zip);
  } catch (error) {
    logZipLookup(error);
    if (isZipTimeout(error)) return zipTimeout();
    return unavailable();
  }
  if (!hit) {
    return json(
      {
        error: "not_found",
        message: "No congressional district is published for that ZIP",
        code: "zip_not_found",
      },
      404,
    );
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const body = { ...parsed.query, hit };
  try {
    const stored = await Promise.race([
      deps.repository().listRacesByCycle(parsed.query.year),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("ZIP race read timed out")), 650);
      }),
    ]);
    return json(zipLookupBody({ ...body, races: visibleRaces(stored) }));
  } catch (error) {
    logReadError("lookupZip", error);
    return json(zipLookupBody({ ...body, races: [] }));
  } finally {
    clearTimeout(timer);
  }
}

export async function getFreshness(
  request: Request,
  deps: ApiDeps,
): Promise<Response> {
  const denied = rejectUnauthorized(request, deps.env);
  if (denied) return denied;

  try {
    const watermark = await deps.repository().getWatermark();
    return json(freshnessBody(watermark));
  } catch (error) {
    logReadError("getWatermark", error);
    return unavailable();
  }
}

async function loadCandidateWithRace(repo: ApiRepository, candidateId: string): Promise<CandidateResponse | null> {
  const candidate = await loadCleanCandidate(repo, candidateId);
  if (!candidate) return null;
  const presented = presentCandidate(candidate);
  if (!presented) return null;
  const race = await loadVisibleRace(repo, candidate.raceId);
  const listed = race ? await loadPublicCandidates(repo, race.raceId) : [];
  const group =
    listed.find(
      (row) =>
        row.candidateId === presented.candidateId ||
        row.alternateFilings.some((alternate) => alternate.candidateId === presented.candidateId),
    ) ?? presented;
  const linked = race ? await withCrossContestFilings(repo, [group], race) : [group];
  const person = linked[0] ?? group;
  return versioned({
    candidate: {
      ...presented,
      filings: person.filings,
      writeIn: person.writeIn,
      multiFiling: person.multiFiling,
    },
    race: race ? signalRace(race) : null,
  });
}

function freshnessBody(watermark: IngestWatermark | null): FreshnessResponse {
  return versioned({
    watermark,
    scope: FORM2_SCOPE,
    filingsSoFarOnly: true as const,
    scopeNote: FORM2_SCOPE_NOTE,
    refreshedAt: watermark?.updatedAt ?? null,
  });
}

function zipBadRequest(message: string): Response {
  const invalidZip = /zip must be a 5-digit/i.test(message);
  return json(
    {
      error: "bad_request",
      message,
      ...(invalidZip ? { code: "invalid_zip" } : {}),
    },
    400,
  );
}

function zipTimeout(): Response {
  return json(
    {
      error: "unavailable",
      message: "ZIP lookup did not finish in time.",
      code: "timeout",
    },
    503,
  );
}

function isZipTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "AbortError" ||
    error.name === "TimeoutError" ||
    (error instanceof ZipLookupError && /timed out/i.test(error.message))
  );
}

function logZipLookup(error: unknown): void {
  const name = error instanceof ZipLookupError || error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`ZIP lookup failed: ${name}: ${message}`);
}

async function refreshedAtFrom(repo: ApiRepository): Promise<string | null> {
  const watermark = await repo.getWatermark();
  return watermark?.updatedAt ?? null;
}
