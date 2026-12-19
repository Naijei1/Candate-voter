import { type ChatSource } from "./types";
import { isPostalState, stateName } from "../data/states";
import { type ZipDistrictHit, censusZipDistricts } from "../geo/zip-districts";
import { type ApiRepository } from "../api/deps";
import { logReadError, loadStoredRaces, filterRaces, loadPublicCandidate, loadRaceIndex, loadCandidateFilings } from "../data/read";
import { type Race, type Filing } from "../types";
import { canonicalUrl, recordTitle } from "./browser";
import { clean } from "@/lib/core/text";
import { congresses, congressesInYear, congressStatus, congressYears, HISTORY_RETRIEVED_AT, HISTORY_SOURCES, nameMatches, normalizeName, ordinal, presidentOn, presidents, presidentsInYear, seatsLine, vicePresidents, vicePresidentsInYear, vicePresidentsOf, yearOf, type Chamber, type CongressRow, type President, type VicePresident } from "../history/us-history";
import { governors, GOVERNORS_AS_OF, GOVERNORS_NOTE, GOVERNORS_SOURCE, hasGovernorRecord, type Governor } from "../governors/us-governors";
import { buildRoster } from "./fastpath";
import { contestAnnotation, cycleCalendar, upcomingRaceRank } from "../data/calendar";
import { filingScope, houseCoverageForRaces } from "../data/coverage";
import { raceCandidates } from "../data/cross-filings";
import { cyclesFromEnv, parseCycle } from "../data/cycles";
import { loadPublicCandidates, loadVisibleRace, type PublicCandidate } from "../data/view";
import { isResourceId } from "../api/ids";
import { CONGRESS_SOURCE, delegationFor, seatLabel } from "../congress/officeholders";
import { KY_BALLOT_SOURCES, KY_BALLOT_CHECKED, kyBallot, type KyFinance } from "../site/ky-ballot";
import { chamberFromRaceId, stateFromRaceId, yearFromRaceId } from "./scope";
import { assignmentsFor, COMMITTEE_SOURCE } from "../congress/committees";
import { INCOMING, INCOMING_HEADING, INCOMING_SOURCES, MEMBERS_ELECT_HEADING, incomingFor, incomingPhase, incomingSeatLabel, incomingSource, incomingStatusLabel } from "../congress/incoming";
import { socialLinks } from "../congress/social";
import { LOCAL_CATEGORIES, localOffices } from "../local/offices";
import { DIRECTORY_AS_OF, DIRECTORY_CENSUS_URL, GOVERNMENT_TYPES, countyBoard, countyGovernment, governmentSummary, governmentType, governmentsHref, loadGovernments, searchGovernments } from "../local/governments";
import { generalResult, KY_ELECTION_CALENDAR, KY_FEDERAL_RACES, primaryResults } from "../site/certified-results";
import { winnerName } from "../tv/results-gate";
import { ELECTION_OFFICE_SOURCE, isStateCode, stateConfig } from "../states";
import schemas from "../../content/chat-tools.json";

export function integer(value: unknown, key: string, min: number, max: number): { ok: true; value: number | null } | { ok: false; message: string } { if (value == null) return { ok: true, value: null };
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) return { ok: false, message: `${key} must be an integer from ${min} to ${max}` }; return { ok: true, value }; }

export function text(value: unknown, key: string): { ok: true; value: string | null } | { ok: false; message: string } { if (value == null) return { ok: true, value: null };
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 80) return { ok: false, message: `${key} must be a short, non-empty string` }; return { ok: true, value: value.trim() }; }
export const MAX_SOURCES = 8;
export type ToolContext = { repo: ApiRepository; env: Record<string, string | undefined>; now: Date; root: string; cycle?: number; state?: string; zip?: string; lookupZip?: (zip: string) => Promise<ZipDistrictHit | null>; raceId?: string; office?: Race["office"]; };
export type ToolOutput = | { ok: true; records: number; sources: ChatSource[]; content: Record<string, unknown>; } | { ok: false; unavailable: boolean; message: string };

export function ok( records: number, sources: ChatSource[], content: Record<string, unknown>, ): ToolOutput { return { ok: true, records, sources: dedupeSources(sources).slice(0, MAX_SOURCES), content }; }

export function toolError(message: string): ToolOutput { return { ok: false, unavailable: false, message }; }

export function unavailable(operation: string, error: unknown): ToolOutput { logReadError(operation, error); return { ok: false, unavailable: true, message: "Filing records are unavailable." }; }

export function pageSource(title: string, url: string, asOf: string | null): ChatSource { return { title: title.trim() || "THE VOTE record", url, as_of: asOf?.trim() || "unknown" }; }

export function externalSource(title: string, url: string | null, asOf: string | null): ChatSource | null { if (!url || !/^https:\/\//i.test(url)) return null; return pageSource(title, url, asOf); }

export function dedupeSources(sources: readonly ChatSource[], keyFor = canonicalUrl): ChatSource[] { const seen = new Set<string>(); const unique: ChatSource[] = [];
  for (const source of sources) { const key = keyFor(source.url); if (seen.has(key)) continue; seen.add(key); unique.push(source); } return unique; }

export function asRecord(value: unknown): Record<string, unknown> | null { if (!value || typeof value !== "object" || Array.isArray(value)) return null; return value as Record<string, unknown>; }

export function readState(value: unknown): { ok: true; value: string | null } | { ok: false; message: string } { if (value == null) return { ok: true, value: null };
  if (typeof value !== "string" || !isPostalState(value.trim().toUpperCase())) { return { ok: false, message: "state must be a two-letter postal code" }; } return { ok: true, value: value.trim().toUpperCase() }; }

export function readLimit(value: unknown, fallback: number, max: number): { ok: true; value: number } | { ok: false; message: string } { const limit = integer(value, "limit", 1, max); return limit.ok ? { ok: true, value: limit.value ?? fallback } : limit; }

export function partyPhrase(record: Record<string, unknown>): string { const label = typeof record.partyLabel === "string" ? record.partyLabel.trim() : "";
  const fromCode = typeof record.partyCode === "string" ? record.partyCode.trim() : ""; const fromAffiliation = typeof record.partyAffiliation === "string" ? record.partyAffiliation.trim() : "";
  const code = fromCode || fromAffiliation; if (label && code && label.toUpperCase() !== code.toUpperCase()) return `${label} (${code})`; return label || code || "Affiliation not reported"; }

export function pageRefreshAsOf( refresh: string | null | undefined, recordAt: string | null | undefined, now: Date = new Date(), ): string { const page = refresh?.trim() ?? ""; if (page) return page;
  const record = recordAt?.trim() ?? ""; if (!record || record.toLowerCase() === "unknown") return record || "unknown"; if (stampYearImplausible(record, now)) return "unknown"; return record; }

export function alignSourceAsOf( source: ChatSource, refreshedAt: string | null | undefined, now: Date = new Date(), ): ChatSource { return { ...source, as_of: pageRefreshAsOf(refreshedAt, source.as_of, now) }; }

export async function readIngestRefreshedAt( repo: Pick<ApiRepository, "getWatermark">, ): Promise<string | null> { try { return (await repo.getWatermark())?.updatedAt?.trim() || null; } catch (error) { logReadError("getWatermark", error); return null; } }

function stampYearImplausible(value: string, now: Date): boolean { const year = /^(\d{4})\b/.exec(value); if (!year?.[1]) return false; const parsed = Number(year[1]); return parsed > now.getUTCFullYear() + 1 || parsed < 2000; }
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const KINDS = ["president", "vice_president", "congress"] as const;
type Kind = (typeof KINDS)[number];

function partyIs(control: string, wanted: string): boolean { const clean = (value: string) => { const word = normalizeName(value).replace(/s$/, ""); return word === "democrat" ? "democratic" : word; }; return clean(control) === clean(wanted); }

function term({ number, name, party, start, end }: President | VicePresident) { return { number, name, party, tookOffice: start, leftOffice: end ?? "still in office" }; }

function presidentView(row: President) { const vicePresidents = vicePresidentsOf(row).map(vp => ({ name: vp.name, tookOffice: vp.start, leftOffice: vp.end ?? "still in office" })); return { ...term(row), vicePresidents }; }

function vicePresidentView(row: VicePresident) { return { ...term(row), servedUnder: row.servedUnder }; }

function chamberView(chamber: Chamber) { return { controllingParty: chamber.control ?? "none (no party had the most seats)", basis: chamber.basis, seats: seatsLine(chamber), note: chamber.controlNote ?? undefined, }; }

function congressView(row: CongressRow, now: Date) { const status = congressStatus(row, now); return { congress: `${ordinal(row.number)} Congress`, number: row.number, dates: `${row.start} to ${row.end}`,
    years: congressYears(row), status: status === "incoming" ? `incoming (starts ${row.start}${row.unofficial ? "; counts are unofficial until certified" : ""})` : status === "current" ? "sitting now" : "past",
    senate: chamberView(row.senate), house: chamberView(row.house), presidentAtStart: row.presidentAtStart ?? "none yet (before the first inauguration)", vicePresidentAtStart: row.vicePresidentAtStart ?? "none", }; }

export function runUsHistory(input: Record<string, unknown>, root: string, now: Date): ToolOutput { const kind = input.kind;
  if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind)) return toolError(`kind must be one of ${KINDS.join(", ")}`); const name = text(input.name, "name");
  if (!name.ok) return toolError(name.message); const president = text(input.president, "president"); if (!president.ok) return toolError(president.message); const party = text(input.party, "party");
  if (!party.ok) return toolError(party.message); const number = integer(input.number, "number", 1, 60); if (!number.ok) return toolError(number.message); const congress = integer(input.congress, "congress", 1, 120);
  if (!congress.ok) return toolError(congress.message); const year = integer(input.year, "year", 1789, 2100); if (!year.ok) return toolError(year.message); const officeLastYear = now.getUTCFullYear();
  const congressLastYear = yearOf(congresses().at(-1)?.end ?? "") - 1; if (year.value != null) { const lastYear = kind === "congress" ? congressLastYear : officeLastYear;
    if (year.value > lastYear) return toolError(`No records after ${lastYear}. These records cover only past and current ${kind === "congress" ? "Congresses" : "officeholders"}.`); }
  const limit = readLimit(input.limit, DEFAULT_LIMIT, MAX_LIMIT); if (!limit.ok) return toolError(limit.message); const chamber = input.chamber == null ? null : input.chamber === "senate" || input.chamber === "house" ? input.chamber : undefined;
  if (chamber === undefined) return toolError("chamber must be senate or house"); const page = (hash: string): ChatSource => ({ title: "History: presidents and Congress — THE VOTE", url: `${root}/history#${hash}`, as_of: HISTORY_RETRIEVED_AT });
  const senateSource = HISTORY_SOURCES.senate; const houseSource = HISTORY_SOURCES.house; const kindValue = kind as Kind;
  if (kindValue === "president") { let rows: readonly President[] = presidents(); if (name.value) rows = rows.filter((row) => nameMatches(row.name, name.value as string));
    if (number.value != null) rows = rows.filter((row) => row.number === number.value); if (year.value != null) rows = presidentsInYear(year.value).filter((row) => rows.includes(row));
    if (congress.value != null) { const start = congresses().find((c) => c.number === congress.value)?.start; const at = start ? presidentOn(start) : null; rows = rows.filter((row) => row.number === at?.number); }
    const shown = rows.slice(0, limit.value);
    return { ok: true, records: shown.length, sources: [page("presidents")], content: { kind: "president", presidents: shown.map(presidentView), matched: rows.length, truncated: rows.length > shown.length, note: "Grover Cleveland and Donald Trump each have two numbers." }, }; }
  if (kindValue === "vice_president") { let rows: readonly VicePresident[] = vicePresidents(); if (name.value) rows = rows.filter((row) => nameMatches(row.name, name.value as string));
    if (number.value != null) rows = rows.filter((row) => row.number === number.value); if (year.value != null) rows = vicePresidentsInYear(year.value).filter((row) => rows.includes(row));
    if (president.value) { const matched = presidents().filter((row) => nameMatches(row.name, president.value as string)); const allowed = new Set(matched.flatMap((row) => vicePresidentsOf(row).map((vp) => vp.number)));
      rows = rows.filter((row) => allowed.has(row.number)); } const shown = rows.slice(0, limit.value); return { ok: true, records: shown.length, sources: [page("vice-presidents")], content: {
        kind: "vice_president", vicePresidents: shown.map(vicePresidentView), matched: rows.length, truncated: rows.length > shown.length, note: "A vice president who left office, or who became president, can leave the office empty for a time. Gaps are not filled in.", }, }; }
  let rows: readonly CongressRow[] = congresses(); if (congress.value != null) rows = rows.filter((row) => row.number === congress.value); if (year.value != null) rows = congressesInYear(year.value).filter((row) => rows.includes(row));
  if (party.value) { const wanted = party.value; const sides: Array<"senate" | "house"> = chamber ? [chamber] : ["senate", "house"];
    rows = rows.filter((row) => sides.every((side) => row[side].control != null && partyIs(row[side].control as string, wanted))); } const shown = rows.slice(0, limit.value);
  return { ok: true, records: shown.length, sources: [page("congress"), { title: senateSource.label, url: senateSource.url as string, as_of: HISTORY_RETRIEVED_AT }, { title: houseSource.label, url: houseSource.url as string, as_of: HISTORY_RETRIEVED_AT }], content: {
      kind: "congress", congresses: shown.map((row) => congressView(row, now)), matched: rows.length, truncated: rows.length > shown.length,
      note: "Senate control is as the Senate lists it for the whole Congress. House control is the party with the most seats in the initial election results. Read each note: control sometimes changed during a Congress.", }, }; }
const OFFICES = ["governor"] as const;
const MAX_ROWS = 50;

function canonicalParty(value: string): string { const word = clean(value).replace(/s$/, ""); if (word === "democrat" || word === "democratic") return "democratic"; return word; }

function view(row: Governor & { name: string; party: string }) { return { name: row.name, office: "governor", state: row.state, stateName: row.stateName, seat: `Governor of ${row.stateName}`, party: row.party,
    ...(row.partyNote ? { partyNote: row.partyNote } : {}), currentTermStart: row.termStart, inOfficeSince: row.inOfficeSince, currentTermEndsYear: row.termEndsYear, checkedAgainst: row.verifiedBy, sourceUrl: row.sources[0]?.url ?? GOVERNORS_SOURCE.url, }; }

function sourcesFor(rows: readonly Governor[], asOf: string): ChatSource[] { const sources: ChatSource[] = []; for (const row of rows) { for (const source of row.sources) sources.push({ title: source.title, url: source.url, as_of: asOf }); }
  if (rows.length !== 1) sources.unshift({ title: `Governors — ${GOVERNORS_SOURCE.name}`, url: GOVERNORS_SOURCE.url, as_of: asOf }); return sources; }

export function runStateExecutives(input: Record<string, unknown>, ctxState: string | undefined): ToolOutput { const office = input.office == null ? "governor" : input.office;
  if (typeof office !== "string" || !(OFFICES as readonly string[]).includes(office.toLowerCase())) { return {
      ok: true, records: 0, sources: [], content: { governors: [], note: `No records for ${String(office).slice(0, 60)}. This tool covers governors only. Do not guess who holds that office or their party.` }, }; }
  const state = input.state == null ? null : typeof input.state === "string" && isPostalState(input.state.trim().toUpperCase()) ? input.state.trim().toUpperCase() : undefined; if (state === undefined) return toolError("state must be a two-letter postal code");
  const name = input.name == null ? null : typeof input.name === "string" && input.name.trim().length > 0 && input.name.length <= 80 ? clean(input.name) : undefined; if (name === undefined) return toolError("name must be a short, non-empty string");
  const party = input.party == null ? null : typeof input.party === "string" && input.party.trim().length > 0 && input.party.length <= 80 ? canonicalParty(input.party) : undefined;
  if (party === undefined) return toolError("party must be a short, non-empty string"); let rows: readonly Governor[] = governors(); const wanted = state ?? (name == null && party == null ? ctxState ?? null : null);
  if (wanted) rows = rows.filter((row) => row.state === wanted); if (name) rows = rows.filter((row) => row.name != null && clean(row.name).includes(name));
  if (party) rows = rows.filter((row) => row.party != null && canonicalParty(row.party) === party); if (!wanted && name == null && party == null) return toolError("Pass a state (two-letter postal code), a name or a party.");
  const withRecords = rows.filter(hasGovernorRecord); const gaps = rows.filter((row) => !hasGovernorRecord(row)); const shown = withRecords.slice(0, MAX_ROWS); const asOf = GOVERNORS_AS_OF;
  const stateLabel = wanted ? stateName(wanted) : null; return { ok: true, records: shown.length, sources: shown.length > 0 ? sourcesFor(shown, asOf) : [], content: {
      governors: shown.map(view), matched: withRecords.length, gaps: gaps.map((row) => `${row.stateName}: no verified governor record`), asOf, note: shown.length === 0
          ? `No governor record matched${stateLabel ? ` for ${stateLabel}` : ""}. Say you do not have that record. Do not guess.` : `${GOVERNORS_NOTE} Party is as the National Governors Association lists it.`, ...(wanted ? { state: wanted, stateName: stateLabel } : {}), }, }; }
const MAX_RACES_SCANNED = 40;

function raceFilters(input:Record<string,unknown>,ctx:ToolContext) { const cycle=resolveCycles(input,ctx), state=readState(input.state), office=readOffice(input.office);
  if (!cycle.ok) return cycle; if (!state.ok) return state; if (!office.ok) return office; return {...cycle,stateValue:ctx.state ?? state.value,officeValue:ctx.office ?? office.value}; }

export async function listRaces(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const cycle = raceFilters(input,ctx); if (!cycle.ok) return toolError(cycle.message); const {officeValue} = cycle;
  const stateValue = officeValue === "president" ? null : cycle.stateValue; if (ctx.raceId) return listLockedRace(ctx, cycle.cycles); const limit = readLimit(input.limit, stateValue ? 80 : 20, 80); if (!limit.ok) return toolError(limit.message);
  if (!stateValue && officeValue !== "president") { return toolError("Pass a state, or set office to president. Do not list Senate or House races for every state."); }
  const cycles = cycle.cycles; const listed = await loadRaceIndex(ctx.repo, cycles, { state: stateValue, office: officeValue });
  const races = listed .sort((a, b) => upcomingRaceRank(a) - upcomingRaceRank(b) || a.raceId.localeCompare(b.raceId)) .slice(0, limit.value) .map(chatRace); return raceList(ctx, cycles, races, houseCoverageForRaces(listed, cycles, stateValue)); }

function raceList(ctx: ToolContext, cycles: number[], races: ReturnType<typeof chatRace>[], house: ReturnType<typeof houseCoverageForRaces>) { const sources = races.flatMap(race => sourcesForRace(race, ctx.root));
  return ok(races.length, sources, { cycles, cycleCalendar: cycles.map(cycleCalendar), races, coverage: { ...filingScope, house }, sources: sources.slice(0, MAX_SOURCES), }); }

async function listLockedRace(ctx: ToolContext, cycles: number[]): Promise<ToolOutput> { if (!ctx.raceId) return toolError("raceId is invalid"); const race = await loadVisibleRace(ctx.repo, ctx.raceId);
  const visible = race && raceInYear(race, cycles[0]) && (!ctx.office || race.office === ctx.office); return raceList(ctx, cycles, visible ? [chatRace(race)] : [], []); }

function raceInYear(race: Race, year: number | undefined): boolean { if (year == null) return true; if (race.cycle === year) return true; return race.raceId.startsWith(`${year}-`); }

export async function getRace(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const raceId = readId(input.raceId, "raceId"); if (!raceId.ok) return toolError(raceId.message);
  const mismatch = contestMismatch(raceId.value, ctx); if (mismatch) return toolError(mismatch); const race = await loadVisibleRace(ctx.repo, raceId.value); if (!race) return ok(0, [], { race: null, candidates: [], sources: [] });
  const candidates = await raceCandidates(ctx.repo, race, Boolean(ctx.raceId)); const roster = await buildRoster(race.raceId,ctx,candidates); const annotated = chatRace(race);
  const sources = [ ...sourcesForRace(annotated, ctx.root), ...(roster.coverage === "complete" ? [ pageSource(KY_BALLOT_SOURCES[0].name, KY_BALLOT_SOURCES[0].url, KY_BALLOT_CHECKED), ...roster.candidates.map(p => pageSource(p.displayName, `${ctx.root}/candidates/${p.candidateId}`, KY_BALLOT_CHECKED)), ] : []),
    ...roster.incumbents.map(p => pageSource(p.name, p.url ?? CONGRESS_SOURCE.href, CONGRESS_SOURCE.retrievedAt)), ...candidates.flatMap((candidate) => sourcesForCandidate(candidate, ctx.root)), ];
  return ok( 1 + roster.candidates.length, sources, { race: roster.coverage === "complete" ? { ...annotated, empty: false } : annotated, ...roster, sources: sources.slice(0, MAX_SOURCES) }, ); }

export async function searchCandidates(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const query = typeof input.query === "string" ? input.query.trim() : "";
  if (query.length < 2 || query.length > 80) return toolError("query must be a string from 2 to 80 characters"); const cycle = raceFilters(input,ctx); if (!cycle.ok) return toolError(cycle.message);
  const {stateValue,officeValue} = cycle; const limit = readLimit(input.limit,10,15); if (!limit.ok) return toolError(limit.message); const needle = query.toLowerCase();
  if (isResourceId(query)) { const direct = await loadPublicCandidate(ctx.repo, query);
    if (direct && matchesCandidate(direct, needle)) { const mismatch = contestMismatch(direct.raceId, ctx, true); if (mismatch) return toolError(mismatch); const race = await loadVisibleRace(ctx.repo, direct.raceId);
      const sources = sourcesForCandidate(direct, ctx.root); return ok(1, sources, { matches: [{ candidate: direct, race: race ? chatRace(race) : null }], scannedRaces: 0, truncated: false, sources, }); } }
  let officeFilter = officeValue; const searchState = stateValue ?? (ctx.raceId ? stateFromRaceId(ctx.raceId) ?? undefined : undefined);
  if (ctx.raceId) { const locked = await searchLockedRace(ctx.raceId, needle, limit.value, ctx); if (!locked.ok || locked.records > 0) return locked; officeFilter = null; }
  const matches: Array<{ candidate: PublicCandidate; race: Race }> = []; let scanned = 0; for (const year of cycle.cycles) { const races = await loadStoredRaces(ctx.repo, [year]);
    for (const race of filterRaces(races, { state: searchState, office: officeFilter })) { if (scanned >= MAX_RACES_SCANNED) return searchResult(ctx, matches, scanned, true); scanned++;
      matches.push(...await raceMatches(ctx, race, needle, limit.value - matches.length)); if (matches.length >= limit.value) return searchResult(ctx, matches, scanned); } } return searchResult(ctx, matches, scanned); }

async function raceMatches(ctx: ToolContext, race: Race, needle: string, limit: number) { const candidates = await loadPublicCandidates(ctx.repo, race.raceId);
  return candidates.filter(c => matchesCandidate(c, needle)).slice(0, limit).map(candidate => ({ candidate, race: chatRace(race) })); }

function candidateTool(kind: "race" | "filings") { return async (input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> => { const id = readId(input.candidateId, "candidateId");
    if (!id.ok) return toolError(id.message); const candidate = await loadPublicCandidate(ctx.repo, id.value); if (!candidate) return ok(0, [], { candidate: null, [kind]: kind === "race" ? null : [], sources: [] });
    const mismatch = contestMismatch(candidate.raceId, ctx, true); if (mismatch) return toolError(mismatch); const sources = sourcesForCandidate(candidate, ctx.root); let count = 1; const content: Record<string, unknown> = { candidate };
    if (kind === "race") { const race = await loadVisibleRace(ctx.repo, candidate.raceId); if (race) sources.push(...sourcesForRace(race, ctx.root));
      content.race = race ? chatRace(race) : null; } else { const filings = await loadCandidateFilings(ctx.repo, id.value); content.filings = filings;
      for (const filing of filings) { const source = filingSource(filing, candidate.displayName, ctx.root); sources.push(source); count++; } } return ok(count, sources, { ...content, sources: sources.slice(0, MAX_SOURCES) }); }; }
export const getCandidate = candidateTool("race");
export const listFilings = candidateTool("filings");

async function filingStatus(ctx: ToolContext) { const watermark = await ctx.repo.getWatermark(); const refreshedAt = watermark?.updatedAt ?? null;
  const sources = watermark ? [{ title: "THE VOTE Form 2 ingest watermark", url: `${ctx.root}/sources`, as_of: watermark.updatedAt }] : []; return { watermark, ...filingScope, refreshedAt, sources }; }

export async function getFreshness(_input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const status = await filingStatus(ctx); return ok(Number(!!status.watermark), status.sources, status); }

async function searchLockedRace(raceId: string, needle: string, limit: number, ctx: ToolContext): Promise<ToolOutput> { const race = await loadVisibleRace(ctx.repo, raceId);
  return race ? searchResult(ctx, await raceMatches(ctx, race, needle, limit), 1) : searchResult(ctx, [], 0); }

function searchResult(ctx: ToolContext, matches: { candidate: PublicCandidate; race: Race | null }[], scannedRaces: number, truncated = false) {
  const sources = matches.flatMap(m => sourcesForCandidate(m.candidate, ctx.root)); return ok(matches.length, sources, { matches, scannedRaces, truncated, sources: sources.slice(0, MAX_SOURCES), }); }

export async function getCoverage(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { if (ctx.raceId) return toolError("This page is one contest. Use get_race. Do not report House district coverage or another chamber.");
  const cycle = resolveCycles(input, ctx); if (!cycle.ok) return toolError(cycle.message); const state = readState(input.state); if (!state.ok) return toolError(state.message);
  const stateValue = ctx.state ?? state.value; const cycles = cycle.cycles; const visible = await loadStoredRaces(ctx.repo, cycles); const { refreshedAt, sources } = await filingStatus(ctx);
  const house = houseCoverageForRaces(visible, cycles, stateValue); return ok(house.length, sources, { ...filingScope, refreshedAt, house, sources }); }

function recordSources(title: string, path: string, url: string | null, date: string | null) { const fec = externalSource(title, url, date); const page = pageSource(title, path, date); return fec ? [page, fec] : [page]; }

function sourcesForRace(race: Race, root: string) { return recordSources(recordTitle(race), root + "/races/" + encodeURIComponent(race.raceId), race.sourceUrl, race.updatedAt); }

function sourcesForCandidate(candidate: PublicCandidate, root: string) { const { displayName, candidateId, sourceUrl, updatedAt, sourceLoadedAt, alternateFilings } = candidate;
  const date = updatedAt ?? sourceLoadedAt; const sources = recordSources(displayName, root + "/candidates/" + encodeURIComponent(candidateId), sourceUrl, date);
  for (const alt of alternateFilings ?? []) { const extra = externalSource(displayName + " (" + (alt.fecCandidateId ?? alt.candidateId) + ")", alt.sourceUrl, date); if (extra) sources.push(extra); } return sources; }

function filingSource(filing: Filing, displayName: string, root: string): ChatSource { const date = filing.retrievedAt ?? filing.updatedAt ?? filing.fecLoadTimestamp;
  const title = "FEC Form 2 — " + (displayName.trim() || "Candidate"); return externalSource(title, filing.sourceUrl, date) ?? pageSource(title, root + "/candidates/" + encodeURIComponent(filing.candidateId), date); }

function chatRace(race: Race): Race & ReturnType<typeof contestAnnotation> { return { ...race, ...contestAnnotation(race) }; }

function matchesCandidate(candidate: PublicCandidate, needle: string): boolean { const haystack = [candidate.displayName, candidate.nameAsFiled ?? "", candidate.candidateId, candidate.fecCandidateId ?? ""] .join("\n") .toLowerCase(); return haystack.includes(needle); }

function readId(value: unknown, key: string): { ok: true; value: string } | { ok: false; message: string } { if (typeof value !== "string" || !isResourceId(value)) { return { ok: false, message: `${key} is invalid` }; } return { ok: true, value }; }

function resolveCycles(input: Record<string, unknown>, ctx: ToolContext): { ok: true; cycles: number[] } | { ok: false; message: string } {
  if (input.cycle != null && input.year != null && input.cycle !== input.year) return { ok: false, message: "year and cycle must match" }; const cycle = readCycle(input.cycle ?? input.year); if (!cycle.ok) return cycle;
  if (ctx.cycle != null) return { ok: true, cycles: [ctx.cycle] }; if (cycle.value != null) return { ok: true, cycles: [cycle.value] }; return { ok: true, cycles: cyclesFromEnv(ctx.env, ctx.now) }; }

function contestMismatch(raceId: string, ctx: ToolContext, allowSameState = false): string | null { const pageState = ctx.raceId ? stateFromRaceId(ctx.raceId) : ctx.state;
  const foundState = stateFromRaceId(raceId); const sameState = Boolean(allowSameState && pageState && foundState && pageState === foundState);
  if (ctx.raceId && raceId !== ctx.raceId && !sameState) { return "Stay on the page contest. Do not look up another race, chamber, or year."; }
  const year = yearFromRaceId(raceId); if (ctx.cycle != null && year != null && year !== ctx.cycle) return "Stay on the page year. Do not look up another election year.";
  const office = chamberFromRaceId(raceId); if (ctx.office && office && office !== ctx.office && !sameState) return "Stay on the page chamber. Do not look up another chamber.";
  const state = stateFromRaceId(raceId); if (ctx.state && state && state !== ctx.state) return "Stay on the page state. Do not look up another state."; return null; }

function readCycle(value: unknown): { ok: true; value: number | null } | { ok: false; message: string } { if (value == null) return { ok: true, value: null };
  if (typeof value !== "number" || !Number.isInteger(value)) return { ok: false, message: "cycle must be an integer from 1980 to 2100" };
  const parsed = parseCycle(String(value)); if (parsed == null) return { ok: false, message: "cycle must be an integer from 1980 to 2100" }; return { ok: true, value: parsed }; }

function readOffice(value: unknown): { ok: true; value: Race["office"] | null } | { ok: false; message: string } { if (value == null) return { ok: true, value: null };
  if (value === "president" || value === "senate" || value === "house") return { ok: true, value }; return { ok: false, message: "office must be president, senate, or house" }; }
const GOV_DEFAULT = 8;
const GOV_MAX = 10;

function fiftyState(input: Record<string, unknown>, ctx: ToolContext): { ok: true; value: ReturnType<typeof stateConfig> } | { ok: false; message: string } { const requested = readState(input.state);
  if (!requested.ok) return requested; const code = ctx.state ?? requested.value ?? (ctx.raceId ? stateFromRaceId(ctx.raceId) : null); if (!code) return { ok: false, message: "Pass a state: a two-letter postal code." };
  if (!isStateCode(code)) return { ok: false, message: "THE VOTE covers the 50 states. Pass one of their postal codes." }; return { ok: true, value: stateConfig(code) }; }

function sectionPath(state: { code: string; slug: string }, section: "delegation" | "incoming"): string { return state.code === "KY" ? `/officeholders#${section === "incoming" ? "incoming" : "o-s"}` : `/states/${state.slug}#${section}`; }

function congressionalScope(input: Record<string, unknown>, ctx: ToolContext) { const state = fiftyState(input, ctx); if (!state.ok) return state; const { office } = input;
  if (office != null && office !== "senate" && office !== "house") return { ok: false as const, message: "office must be senate or house" }; const parsed = integer(input.district, "district", 0, 60); if (!parsed.ok) return parsed; const district = parsed.value;
  const matches = (seat: { office: string; district?: number | null }) => (!office || seat.office === office) && (district == null || (seat.office === "house" && (seat.district ?? 0) === district)); return { ...state, office, district, matches }; }

function fields<T extends object,K extends keyof T>(row:T,...keys:K[]):Pick<T,K> { return Object.fromEntries(keys.map(key=>[key,row[key]])) as Pick<T,K>; }

export async function listOfficeholders(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const state = congressionalScope(input, ctx); if (!state.ok) return toolError(state.message);
  const { office, district } = state; const delegation = delegationFor(state.value.code, ctx.now); const members = [...delegation.senators, ...delegation.representatives].filter(state.matches) .map((member) => ({
      ...fields(member,"name","office","district","party","termStart","termEnd","url"), seat: seatLabel(member), socialMedia: socialLinks(member.social).map((link) => ({ network: link.network, handle: link.handle, url: link.href })),
      committees: assignmentsFor(member.bioguide).map((item) => ({ ...fields(item,"committee","subcommittee","role","chamber"), })), })); const asOf = CONGRESS_SOURCE.retrievedAt;
  const sources: ChatSource[] = [ { title: `${state.value.name} in Congress — THE VOTE`, url: `${ctx.root}${sectionPath(state.value, "delegation")}`, as_of: asOf }, { title: `Members of Congress — ${CONGRESS_SOURCE.name}`, url: CONGRESS_SOURCE.href, as_of: asOf },
    { title: `Committee assignments (${COMMITTEE_SOURCE.congress}th Congress) — ${COMMITTEE_SOURCE.name}`, url: COMMITTEE_SOURCE.dataUrl, as_of: COMMITTEE_SOURCE.retrievedAt }, ]; return ok( members.length, sources, {
      state: state.value.code, stateName: state.value.name, members, vacantHouseDistricts: office === "senate" ? [] : delegation.vacantDistricts.filter((code) => district == null || Number(code) === district), retrievedAt: asOf,
      committeesNote: `Committee roles are ${COMMITTEE_SOURCE.congress}th Congress assignments as of ${COMMITTEE_SOURCE.retrievedAt.slice(0, 10)}. The ${INCOMING.congress}th Congress sets its own after Jan. 3, 2027.`, sources, }, ); }

function incomingNote(statuses: string[]): string { const parts: string[] = []; if (statuses.includes("certified")) parts.push("Seats marked certified have a result certified by the state, named in each seat's source.");
  if (statuses.some((status) => status.startsWith("member-elect"))) parts.push("Members-elect are unofficial until their state certifies."); if (statuses.includes("continuing")) parts.push("Continuing senators' terms run past Jan. 3, 2027.");
  if (statuses.includes("pending")) parts.push("Seats with the result pending have no named winner."); parts.push("Nothing here is a projection."); return parts.join(" "); }

export async function getIncomingCongress(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const state = congressionalScope(input, ctx); if (!state.ok) return toolError(state.message);
  const incoming = incomingFor(state.value.code); const phase = incomingPhase(ctx.now); const seats = [...incoming.senators, ...incoming.representatives].filter(state.matches) .map((seat) => ({
      seat: incomingSeatLabel(seat), ...fields(seat,"office","district","name","party","note"), status: seat.status === "unofficial" ? "member-elect, unofficial until the state certifies" : seat.status,
      statusLabel: incomingStatusLabel(seat), certifiedOn: seat.certifiedOn ?? null, source: incomingSource(seat.source)?.name ?? seat.source, })); const used = [...new Set(seats.map((seat) => seat.source))];
  const sources: ChatSource[] = [ { title: `${state.value.name} ${INCOMING_HEADING} — THE VOTE`, url: `${ctx.root}${sectionPath(state.value, "incoming")}`, as_of: INCOMING.asOf }, ...used.flatMap((name) => {
      const source = INCOMING_SOURCES.find((item) => item.name === name); return source ? [{ title: source.name, url: source.url ?? `${ctx.root}/officeholders`, as_of: INCOMING.asOf }] : []; }), ]; return ok( seats.length, sources, {
      state: state.value.code, stateName: state.value.name, congress: INCOMING.congress, takesOfficeOn: INCOMING.convenes, phase: phase.phase, group: MEMBERS_ELECT_HEADING, seats, note: incomingNote(seats.map((seat) => seat.status)), asOf: INCOMING.asOf, sources, }, ); }

export async function getLocalOffices(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const state = fiftyState(input, ctx);
  if (!state.ok) return toolError(state.message); const category = input.category == null ? null : LOCAL_CATEGORIES.find((item) => item.id === input.category)?.id;
  if (category === undefined) return toolError(`category must be one of ${LOCAL_CATEGORIES.map((item) => item.id).join(", ")}`); const taxonomy = localOffices(state.value.code);
  const offices = (taxonomy?.offices ?? []) .filter((office) => !category || office.category === category) .map((office) => ({ category: office.category, name: office.name, note: office.note, onlyCounty: office.onlyCounty }));
  const sources: ChatSource[] = [ { title: `${state.value.name} local offices — THE VOTE`, url: `${ctx.root}/states/${state.value.slug}#local`, as_of: "unknown" }, { title: state.value.electionOffice.label, url: state.value.electionOffice.href, as_of: ELECTION_OFFICE_SOURCE.retrievedAt }, ];
  return ok( offices.length, sources, { state: state.value.code, stateName: state.value.name, offices, inventory: "Elected Offices by State", countyBallots: "Not in the records yet.", electionOffice: state.value.electionOffice, sources, }, ); }

export async function getLocalGovernments(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const state = fiftyState(input, ctx); if (!state.ok) return toolError(state.message);
  const type = input.type == null ? "" : governmentType(typeof input.type === "string" ? input.type : ""); if (type === null) return toolError(`type must be one of ${GOVERNMENT_TYPES.map((item) => item.id).join(", ")}`);
  const name = input.name == null ? "" : typeof input.name === "string" ? input.name.replace(/\s+/g, " ").trim() : null; if (name === null || name.length > 80) return toolError("name must be text of at most 80 characters");
  const limit = readLimit(input.limit, GOV_DEFAULT, GOV_MAX); if (!limit.ok) return toolError(limit.message); const loading = loadGovernments(state.value.code);
  const summary = governmentSummary(state.value.code); if (!loading || !summary) return toolError("The local government directory has no records for this state."); const directory = await loading;
  const requested = input.county == null ? "" : typeof input.county === "string" ? input.county.replace(/\s+/g, " ").trim() : null; if (requested === null || requested.length > 80) return toolError("county must be text of at most 80 characters");
  const wanted = requested.toLowerCase().replace(/[’']/g, "'"); const county = requested ? (directory.file.counties.find((item) => item.toLowerCase() === wanted) ??
      directory.file.counties.find((item) => item.toLowerCase().replace(/ (county|parish|borough|census area|municipality)$/, "") === wanted.replace(/ (county|parish|borough|census area|municipality)$/, "")) ?? null) : "";
  if (requested && county === null) { return toolError(`No county named "${requested}" in ${state.value.name}. Counties: ${directory.file.counties.slice(0, 12).join(", ")}${directory.file.counties.length > 12 ? ", …" : ""}.`); }
  const found = searchGovernments(directory, { q: name, county: county ?? "", type, pageSize: limit.value }); const board = county ? countyBoard(directory, county) : null;
  const body = county ? countyGovernment(directory, county)?.body ?? null : null; const pageUrl = `${ctx.root}${governmentsHref(state.value.code, { q: name, county: county ?? "", type })}`;
  const sources: ChatSource[] = [ { title: `${state.value.name} local governments — THE VOTE`, url: pageUrl, as_of: DIRECTORY_AS_OF }, { title: "U.S. Census Bureau, Government Units Listing", url: DIRECTORY_CENSUS_URL, as_of: DIRECTORY_AS_OF }, ];
  if (board) sources.push({ title: "WhoGoverns county government open data", url: "https://whogoverns.org/data", as_of: "unknown" });
  return ok( found.total, sources, { state: state.value.code, stateName: state.value.name, asOf: DIRECTORY_AS_OF, stateTotals: Object.fromEntries(summary.byType.map((item) => [item.id, item.count])),
      filters: { county: county || null, type: type || null, name: name || null }, matches: found.total, shown: found.items.length, truncated: found.total > found.items.length, governments: found.items.map((item) => ({
        ...fields(item,"name","type","kind","county","website","dormant"), governingBody: item.body, partOf: item.parent, councilOffices: item.council ? item.council.groups.map((group) => (group.seats > 1 ? `${group.title} x${group.seats}` : group.title)) : null, })),
      countyBoard: county ? { county, governingBody: body, offices: board?.offices ?? null } : null, note: "A blank means the source did not report it. Office titles only; the records do not name the people who hold them.", sources, }, ); }

export async function getKentuckyBallot(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const name = typeof input.name === "string" ? input.name.trim().toLowerCase() : "";
  if (name && (name.length < 2 || name.length > 80)) return toolError("name must be 2 to 80 characters"); const requested = typeof input.raceId === "string" ? input.raceId : null; const kentuckyRaces: readonly string[] = KY_FEDERAL_RACES;
  if (requested && !kentuckyRaces.includes(requested)) { return toolError("raceId must be 2026-senate-KY or 2026-house-KY-01 to 2026-house-KY-06."); }
  const pageRace = ctx.raceId && kentuckyRaces.includes(ctx.raceId) ? ctx.raceId : null; const raceIds = requested ? [requested] : name ? [...kentuckyRaces] : pageRace ? [pageRace] : [];
  if (raceIds.length === 0) return toolError("Pass a Kentucky raceId or a candidate name."); const state = stateConfig("KY");
  const certification = KY_ELECTION_CALENDAR.find((item) => /certif/i.test(item.label))?.date ?? null; const races = raceIds.flatMap((raceId) => { const ballot = kyBallot(raceId);
    if (!ballot) return []; const people = ballot.people.filter((person) => !name || person.name.toLowerCase().includes(name)); if (people.length === 0) return []; const general = generalResult(raceId);
    const winner = winnerName(raceId); return [{ raceId, title: raceId.includes("senate") ? "U.S. Senate, Kentucky" : `U.S. House, Kentucky District ${Number(raceId.slice(-2))}`, people: people.map((person) => ({
        name: person.name, party: person.party, role: person.role, holdsOffice: person.holdsOffice, money: person.finance ? ballotMoney(person.finance) : null, })), primaries: primaryResults(raceId).flatMap((result) => { const won = result.candidates.find((candidate) => candidate.winner);
        return won ? [{ party: result.party, winner: won.name, certified: result.certificationDate }] : []; }), general: winner ? { status: "won", winner, certified: general?.status === "certified" ? general.certificationDate : null }
        : general?.status === "pending" ? { status: "not certified yet", certificationDue: general.scheduledCertificationDate } : { status: "not certified yet", certificationDue: certification }, }]; });
  const sources: ChatSource[] = [ ...races.map((race) => pageSource(race.title, `${ctx.root}/races/${race.raceId}`, KY_BALLOT_CHECKED)), ...races.flatMap((race) => race.people.flatMap((person) => { const money = person.money;
      return money ? [pageSource(`${money.source} — ${person.name}`, money.sourceUrl, money.through)] : []; })), { title: state.results.official.label, url: state.results.official.href, as_of: certification ?? KY_BALLOT_CHECKED }, ];
  return ok( races.reduce((total, race) => total + race.people.length, 0), sources, { races, ballotChecked: KY_BALLOT_CHECKED, officialResults: state.results.official.href, sources: sources.slice(0, MAX_SOURCES) }, ); }

function ballotMoney(finance: KyFinance) { return { raised: finance.receipts, spent: finance.disbursements, cashOnHand: finance.cash, debts: finance.debts, through: finance.coverageEnd, report: finance.report, source: finance.sourceLabel, sourceUrl: finance.sourceUrl, }; }
type ToolSpec = { name: string; description: string; inputSchema: Record<string, unknown>; run: (input: Record<string, unknown>, ctx: ToolContext) => Promise<ToolOutput>; };

async function lookupZip(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> { const zip = typeof input.zip === "string" ? input.zip.match(/^(\d{5})(?:-\d{4})?$/)?.[1] : null;
  if (!zip) return toolError("Use five ZIP digits."); try { const result = await (ctx.lookupZip ?? censusZipDistricts)(zip); const hit = result && isStateCode(result.state) ? result : null;
    const source = pageSource("U.S. Census Bureau", "https://tigerweb.geo.census.gov/", "unknown"); const districts = hit?.districts ?? []; const split = districts.length > 1; return ok(hit ? 1 : 0, [source], {
      zip, state: hit?.state ?? null, districts, split, source, ...(split ? { note: "Enter a street address in the official voter lookup." } : {}), }); } catch { return toolError("ZIP lookup unavailable."); } }

export function defineTool(name: keyof typeof schemas, run: ToolSpec["run"], source: "static" | "filings" = "filings"): ToolSpec { if (source === "static") return { ...schemas[name], run };
  return { ...schemas[name], async run(input, ctx) { const refresh = readIngestRefreshedAt(ctx.repo); try { const result = await run(input, ctx); if (!result.ok) return result; const stamp = await refresh;
      const sources = result.sources.map(row => ({ ...row, as_of: pageRefreshAsOf(stamp, row.as_of, ctx.now) })); return { ...result, sources, content: transformRecords(result.content, row => {
        return typeof row.as_of === "string" ? { ...row, as_of: pageRefreshAsOf(stamp, row.as_of, ctx.now) } : row; }) as Record<string, unknown> }; } catch (error) { return unavailable(name, error); } } }; }
type Runner = ToolSpec["run"];
const filings: Partial<Record<keyof typeof schemas,Runner>> = { list_races:listRaces, get_race:getRace, search_candidates:searchCandidates, get_candidate:getCandidate, list_filings:listFilings, get_coverage:getCoverage, get_freshness:getFreshness };
const lookups: Partial<Record<keyof typeof schemas,Runner>> = { lookup_zip:lookupZip, list_officeholders:listOfficeholders, get_incoming_congress:getIncomingCongress,
  get_local_offices:getLocalOffices, get_local_governments:getLocalGovernments, get_kentucky_ballot:getKentuckyBallot, get_state_executives:async (input,ctx)=>runStateExecutives(input,ctx.state), get_us_history:async (input,ctx)=>runUsHistory(input,ctx.root,ctx.now) };
export const CHAT_TOOL_SPECS = Object.values(schemas);
const tools = new Map<string,ToolSpec>();
for (const name of Object.keys(schemas) as (keyof typeof schemas)[]) { const run = filings[name] ?? lookups[name]; if (!run) throw new Error("Missing chat tool "+name); tools.set(name,defineTool(name,run,filings[name] ? "filings" : "static")); }

export async function executeChatTool(name:string,input:unknown,ctx:ToolContext):Promise<ToolOutput> { const tool=tools.get(name), record=asRecord(input);
  if (!tool) return toolError("Unknown tool "+name); return record ? tool.run(record,ctx) : toolError("Tool input must be an object"); }
type Fields = Record<string, unknown>;

function transformRecords(value: unknown, apply: (row: Fields) => Fields): unknown { if (Array.isArray(value)) return value.map(item => transformRecords(item, apply));
  if (!value || typeof value !== "object") return value; const row: Fields = {}; for (const [key, child] of Object.entries(value)) row[key] = transformRecords(child, apply); return apply(row); }

export function modelToolContent(content: Fields): Fields { return transformRecords(content, row => { delete row.sources; if (typeof row.scopeNote === "string") row.scopeNote = "Based on public FEC records. Filings so far are not a full ballot.";
    if (typeof row.partyLabel !== "string") return row; row.party = partyPhrase(row); delete row.partyLabel; delete row.partyCode; delete row.partyAffiliation; return row; }) as Fields; }
