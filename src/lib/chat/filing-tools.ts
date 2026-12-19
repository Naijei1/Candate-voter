import { type ChatSource } from "./types";
import { buildRoster } from "./roster";
import { contestAnnotation, cycleCalendar, upcomingRaceRank } from "../data/calendar";
import { filingScope, houseCoverageForRaces } from "../data/coverage";
import { raceCandidates } from "../data/cross-filings";
import { cyclesFromEnv, parseCycle } from "../data/cycles";
import { loadStoredRaces, filterRaces, loadPublicCandidate, loadRaceIndex, loadCandidateFilings } from "../data/read";
import { loadPublicCandidates, loadVisibleRace, type PublicCandidate } from "../data/view";
import { type Filing, type Race } from "../types";
import { isResourceId } from "../api/ids";
import { CONGRESS_SOURCE } from "../congress/officeholders";
import { KY_BALLOT_SOURCES, KY_BALLOT_CHECKED } from "../site/ky-ballot";
import { chamberFromRaceId, stateFromRaceId, yearFromRaceId } from "./entities";
import { humanRaceTitle } from "./polish";
import { partyPhrase, MAX_SOURCES, type ToolContext, type ToolOutput, ok, toolError, pageSource, externalSource, readState, readLimit } from "./tool-result";

const LIST_DEFAULT = 20;

const LIST_STATE_DEFAULT = 80;

const LIST_MAX = 80;

const SEARCH_DEFAULT = 10;

const SEARCH_MAX = 15;

const MAX_RACES_SCANNED = 40;

export async function listRaces(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const cycle = resolveCycles(input, ctx);
  if (!cycle.ok) return toolError(cycle.message);
  const office = readOffice(input.office);
  if (!office.ok) return toolError(office.message);
  const requested = readState(input.state);
  if (!requested.ok) return toolError(requested.message);
  const officeValue = ctx.office ?? office.value;
  const stateValue = officeValue === "president" ? null : (ctx.state ?? requested.value);

  if (ctx.raceId) return listLockedRace(ctx, cycle.cycles);

  const limit = readLimit(input.limit, stateValue ? LIST_STATE_DEFAULT : LIST_DEFAULT, LIST_MAX);
  if (!limit.ok) return toolError(limit.message);

  if (!stateValue && officeValue !== "president") {
    return toolError("Pass a state, or set office to president. Do not list Senate or House races for every state.");
  }
  const cycles = cycle.cycles;
  const listed = await loadRaceIndex(ctx.repo, cycles, { state: stateValue, office: officeValue });
  const races = listed .sort((a, b) => upcomingRaceRank(a) - upcomingRaceRank(b) || a.raceId.localeCompare(b.raceId)) .slice(0, limit.value)
    .map(chatRace);
  return raceList(ctx, cycles, races, houseCoverageForRaces(listed, cycles, stateValue));
}

function raceList(ctx: ToolContext, cycles: number[], races: ReturnType<typeof chatRace>[], house: ReturnType<typeof houseCoverageForRaces>) {
  const sources = races.flatMap(race => sourcesForRace(race, ctx.root));
  return ok(races.length, sources, races.map(raceSnippet), {
    cycles, cycleCalendar: cycles.map(cycleCalendar), races, coverage: { ...filingScope, house }, sources: sources.slice(0, MAX_SOURCES),
  });
}

async function listLockedRace(ctx: ToolContext, cycles: number[]): Promise<ToolOutput> {
  if (!ctx.raceId) return toolError("raceId is invalid");
  const race = await loadVisibleRace(ctx.repo, ctx.raceId);
  const visible = race && raceInYear(race, cycles[0]) && (!ctx.office || race.office === ctx.office);
  return raceList(ctx, cycles, visible ? [chatRace(race)] : [], []);
}

function raceInYear(race: Race, year: number | undefined): boolean {
  if (year == null) return true;
  if (race.cycle === year) return true;
  return race.raceId.startsWith(`${year}-`);
}

export async function getRace(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const raceId = readId(input.raceId, "raceId");
  if (!raceId.ok) return toolError(raceId.message);
  const mismatch = contestMismatch(raceId.value, ctx);
  if (mismatch) return toolError(mismatch);
  const race = await loadVisibleRace(ctx.repo, raceId.value);
  if (!race) return ok(0, [], [], { race: null, candidates: [], sources: [] });
  const candidates = await raceCandidates(ctx.repo, race, Boolean(ctx.raceId));
  const roster = await buildRoster(race.raceId,ctx,candidates);
  const annotated = chatRace(race);
  const sources = [
    ...sourcesForRace(annotated, ctx.root),
    ...(roster.coverage === "complete" ? [
      pageSource(KY_BALLOT_SOURCES[0].name, KY_BALLOT_SOURCES[0].url, KY_BALLOT_CHECKED),
      ...roster.candidates.map(p => pageSource(p.displayName, `${ctx.root}/candidates/${p.candidateId}`, KY_BALLOT_CHECKED)),
    ] : []),
    ...roster.incumbents.map(p => pageSource(p.name, p.url ?? CONGRESS_SOURCE.href, CONGRESS_SOURCE.retrievedAt)),
    ...candidates.flatMap((candidate) => sourcesForCandidate(candidate, ctx.root)),
  ];
  return ok(
    1 + roster.candidates.length,
    sources,
    [raceSnippet(annotated), ...roster.candidates.map(p=>p.displayName+" — "+p.partyLabel+" "+p.status)],
    { race: roster.coverage === "complete" ? { ...annotated, empty: false } : annotated, ...roster, sources: sources.slice(0, MAX_SOURCES) },
  );
}

export async function searchCandidates(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const query = typeof input.query === "string" ? input.query.trim() : "";
  if (query.length < 2 || query.length > 80) return toolError("query must be a string from 2 to 80 characters");
  const cycle = resolveCycles(input, ctx);
  if (!cycle.ok) return toolError(cycle.message);
  const state = readState(input.state);
  if (!state.ok) return toolError(state.message);
  const office = readOffice(input.office);
  if (!office.ok) return toolError(office.message);
  const limit = readLimit(input.limit, SEARCH_DEFAULT, SEARCH_MAX);
  if (!limit.ok) return toolError(limit.message);

  const needle = query.toLowerCase();
  const stateValue = ctx.state ?? state.value;
  const officeValue = ctx.office ?? office.value;
  if (isResourceId(query)) {
    const direct = await loadPublicCandidate(ctx.repo, query);
    if (direct && matchesCandidate(direct, needle)) {
      const mismatch = contestMismatch(direct.raceId, ctx, true);
      if (mismatch) return toolError(mismatch);
      const race = await loadVisibleRace(ctx.repo, direct.raceId);
      const sources = sourcesForCandidate(direct, ctx.root);
      return ok(1, sources, [candidateSnippet(direct)], {
        matches: [{ candidate: direct, race: race ? chatRace(race) : null }],
        scannedRaces: 0,
        truncated: false,
        sources,
      });
    }
  }

  let officeFilter = officeValue;
  const searchState = stateValue ?? (ctx.raceId ? stateFromRaceId(ctx.raceId) ?? undefined : undefined);
  if (ctx.raceId) {
    const locked = await searchLockedRace(ctx.raceId, needle, limit.value, ctx);
    if (!locked.ok || locked.records > 0) return locked;
    officeFilter = null;
  }

  const matches: Array<{ candidate: PublicCandidate; race: Race }> = [];
  let scanned = 0;
  for (const year of cycle.cycles) {
    const races = await loadStoredRaces(ctx.repo, [year]);
    for (const race of filterRaces(races, { state: searchState, office: officeFilter })) {
      if (scanned >= MAX_RACES_SCANNED) return searchResult(ctx, matches, scanned, true);
      scanned++;
      matches.push(...await raceMatches(ctx, race, needle, limit.value - matches.length));
      if (matches.length >= limit.value) return searchResult(ctx, matches, scanned);
    }
  }
  return searchResult(ctx, matches, scanned);
}

async function raceMatches(ctx: ToolContext, race: Race, needle: string, limit: number) {
  const candidates = await loadPublicCandidates(ctx.repo, race.raceId);
  return candidates.filter(c => matchesCandidate(c, needle)).slice(0, limit).map(candidate => ({ candidate, race: chatRace(race) }));
}

function candidateTool(kind: "race" | "filings") {
  return async (input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> => {
    const id = readId(input.candidateId, "candidateId");
    if (!id.ok) return toolError(id.message);
    const candidate = await loadPublicCandidate(ctx.repo, id.value);
    if (!candidate) return ok(0, [], [], { candidate: null, [kind]: kind === "race" ? null : [], sources: [] });
    const mismatch = contestMismatch(candidate.raceId, ctx, true);
    if (mismatch) return toolError(mismatch);
    const sources = sourcesForCandidate(candidate, ctx.root);
    const snippets = [candidateSnippet(candidate)];
    const content: Record<string, unknown> = { candidate };
    if (kind === "race") {
      const race = await loadVisibleRace(ctx.repo, candidate.raceId);
      if (race) sources.push(...sourcesForRace(race, ctx.root));
      content.race = race ? chatRace(race) : null;
    } else {
      const filings = await loadCandidateFilings(ctx.repo, id.value);
      content.filings = filings;
      for (const filing of filings) {
        const source = filingSource(filing, candidate.displayName, ctx.root);
        sources.push(source);
        snippets.push(source.title);
      }
    }
    return ok(snippets.length, sources, snippets, { ...content, sources: sources.slice(0, MAX_SOURCES) });
  };
}

export const getCandidate = candidateTool("race");
export const listFilings = candidateTool("filings");

async function filingStatus(ctx: ToolContext) {
  const watermark = await ctx.repo.getWatermark();
  const refreshedAt = watermark?.updatedAt ?? null;
  const sources = watermark ? [{ title: "THE VOTE Form 2 ingest watermark", url: `${ctx.root}/sources`, as_of: watermark.updatedAt }] : [];
  return { watermark, ...filingScope, refreshedAt, sources };
}

export async function getFreshness(_input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const status = await filingStatus(ctx);
  const snippets = status.watermark ? [`Ingest watermark ${status.watermark.lastStatus}`] : [];
  return ok(snippets.length, status.sources, snippets, status);
}

async function searchLockedRace(raceId: string, needle: string, limit: number, ctx: ToolContext): Promise<ToolOutput> {
  const race = await loadVisibleRace(ctx.repo, raceId);
  return race ? searchResult(ctx, await raceMatches(ctx, race, needle, limit), 1) : searchResult(ctx, [], 0);
}

function searchResult(ctx: ToolContext, matches: { candidate: PublicCandidate; race: Race | null }[], scannedRaces: number, truncated = false) {
  const sources = matches.flatMap(m => sourcesForCandidate(m.candidate, ctx.root));
  return ok(matches.length, sources, matches.map(m => candidateSnippet(m.candidate)), {
    matches, scannedRaces, truncated, sources: sources.slice(0, MAX_SOURCES),
  });
}

export async function getCoverage(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  if (ctx.raceId) return toolError("This page is one contest. Use get_race. Do not report House district coverage or another chamber.");
  const cycle = resolveCycles(input, ctx);
  if (!cycle.ok) return toolError(cycle.message);
  const state = readState(input.state);
  if (!state.ok) return toolError(state.message);
  const stateValue = ctx.state ?? state.value;
  const cycles = cycle.cycles;
  const visible = await loadStoredRaces(ctx.repo, cycles);
  const { refreshedAt, sources } = await filingStatus(ctx);
  const house = houseCoverageForRaces(visible, cycles, stateValue);
  return ok(house.length, sources, house.map(coverageSnippet), { ...filingScope, refreshedAt, house, sources });
}

function coverageSnippet(row: { cycle: number; state: string | null; districtsWithFilings: number; districtsTotal: number; }): string {
  const where = row.state ?? "the 50 states";
  return `${row.cycle} House, ${where}: ${row.districtsWithFilings} of ${row.districtsTotal} districts have Form 2 filings`;
}

function recordSources(title: string, path: string, url: string | null, date: string | null) {
  const fec = externalSource(title, url, date);
  const page = pageSource(title, path, date);
  return fec ? [page, fec] : [page];
}

function sourcesForRace(race: Race, root: string) {
  return recordSources(humanRaceTitle(race), root + "/races/" + encodeURIComponent(race.raceId), race.sourceUrl, race.updatedAt);
}

function sourcesForCandidate(candidate: PublicCandidate, root: string) {
  const { displayName, candidateId, sourceUrl, updatedAt, sourceLoadedAt, alternateFilings } = candidate;
  const date = updatedAt ?? sourceLoadedAt;
  const sources = recordSources(displayName, root + "/candidates/" + encodeURIComponent(candidateId), sourceUrl, date);
  for (const alt of alternateFilings ?? []) {
    const extra = externalSource(displayName + " (" + (alt.fecCandidateId ?? alt.candidateId) + ")", alt.sourceUrl, date);
    if (extra) sources.push(extra);
  }
  return sources;
}

function filingSource(filing: Filing, displayName: string, root: string): ChatSource {
  const date = filing.retrievedAt ?? filing.updatedAt ?? filing.fecLoadTimestamp;
  const title = "FEC Form 2 — " + (displayName.trim() || "Candidate");
  return externalSource(title, filing.sourceUrl, date) ?? pageSource(title, root + "/candidates/" + encodeURIComponent(filing.candidateId), date);
}

function chatRace(race: Race): Race & ReturnType<typeof contestAnnotation> { return { ...race, ...contestAnnotation(race) }; }

function raceSnippet(race: Race): string { return humanRaceTitle(race); }

function candidateSnippet(candidate: PublicCandidate): string {
  const note = candidate.multiFilingNote ? ` ${candidate.multiFilingNote}` : "";
  return `${candidate.displayName} — ${partyPhrase(candidate)} (\`${candidate.candidateId}\`).${note}`;
}

function matchesCandidate(candidate: PublicCandidate, needle: string): boolean {
  const haystack = [candidate.displayName, candidate.nameAsFiled ?? "", candidate.candidateId, candidate.fecCandidateId ?? ""] .join("\n")
    .toLowerCase();
  return haystack.includes(needle);
}

function readId(value: unknown, key: string): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof value !== "string" || !isResourceId(value)) {
    return { ok: false, message: `${key} is invalid` };
  }
  return { ok: true, value };
}

function resolveCycles(input: Record<string, unknown>, ctx: ToolContext): { ok: true; cycles: number[] } | { ok: false; message: string } {
  if (input.cycle != null && input.year != null && input.cycle !== input.year) return { ok: false, message: "year and cycle must match" };
  const cycle = readCycle(input.cycle ?? input.year);
  if (!cycle.ok) return cycle;
  if (ctx.cycle != null) return { ok: true, cycles: [ctx.cycle] };
  if (cycle.value != null) return { ok: true, cycles: [cycle.value] };
  return { ok: true, cycles: cyclesFromEnv(ctx.env, ctx.now) };
}

function contestMismatch(raceId: string, ctx: ToolContext, allowSameState = false): string | null {
  const pageState = ctx.raceId ? stateFromRaceId(ctx.raceId) : ctx.state;
  const foundState = stateFromRaceId(raceId);
  const sameState = Boolean(allowSameState && pageState && foundState && pageState === foundState);
  if (ctx.raceId && raceId !== ctx.raceId && !sameState) {
    return "Stay on the page contest. Do not look up another race, chamber, or year.";
  }
  const year = yearFromRaceId(raceId);
  if (ctx.cycle != null && year != null && year !== ctx.cycle) return "Stay on the page year. Do not look up another election year.";
  const office = chamberFromRaceId(raceId);
  if (ctx.office && office && office !== ctx.office && !sameState) return "Stay on the page chamber. Do not look up another chamber.";
  const state = stateFromRaceId(raceId);
  if (ctx.state && state && state !== ctx.state) return "Stay on the page state. Do not look up another state.";
  return null;
}

function readCycle(value: unknown): { ok: true; value: number | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "number" || !Number.isInteger(value)) return { ok: false, message: "cycle must be an integer from 1980 to 2100" };
  const parsed = parseCycle(String(value));
  if (parsed == null) return { ok: false, message: "cycle must be an integer from 1980 to 2100" };
  return { ok: true, value: parsed };
}

function readOffice(value: unknown): { ok: true; value: Race["office"] | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (value === "president" || value === "senate" || value === "house") return { ok: true, value };
  return { ok: false, message: "office must be president, senate, or house" };
}
