import schemas from "../../content/chat-tools.json";
import { congresses, congressesInYear, congressStatus, congressYears, HISTORY_RETRIEVED_AT, HISTORY_SOURCES, nameMatches, normalizeName, ordinal, presidentOn, presidents, presidentsInYear, seatsLine, vicePresidents, vicePresidentsInYear, vicePresidentsOf, yearOf, type Chamber, type CongressRow, type President, type VicePresident } from "../history/us-history";
import { type ChatSource } from "./types";
import { governors, GOVERNORS_AS_OF, GOVERNORS_NOTE, GOVERNORS_SOURCE, hasGovernorRecord, type Governor } from "../governors/us-governors";
import { isPostalState, stateName } from "../data/states";
import { censusZipDistricts, type ZipDistrictHit } from "../geo/zip-districts";
import { buildRoster } from "./roster";
import { type ApiRepository } from "../api/deps";
import { contestAnnotation, cycleCalendar, upcomingRaceRank } from "../data/calendar";
import { FORM2_SCOPE, FORM2_SCOPE_NOTE, houseCoverageForRaces } from "../data/coverage";
import { appendExpectedRaces } from "../data/expected-races";
import { withCrossContestFilings } from "../data/cross-filings";
import { collapseIdenticalFilings } from "../data/filings";
import { cyclesFromEnv, parseCycle } from "../data/cycles";
import { logReadError } from "../data/read";
import { loadPublicCandidates, loadVisibleRace, presentCandidate, visibleRaces, type PublicCandidate } from "../data/view";
import { type Filing, type Race } from "../types";
import { isResourceId } from "../api/ids";
import { assignmentsFor, COMMITTEE_SOURCE } from "../congress/committees";
import { INCOMING, INCOMING_HEADING, INCOMING_SOURCES, MEMBERS_ELECT_HEADING, incomingFor, incomingPhase, incomingSeatLabel, incomingSource, incomingStatusLabel } from "../congress/incoming";
import { CONGRESS_SOURCE, delegationFor, seatLabel } from "../congress/officeholders";
import { socialLinks } from "../congress/social";
import { LOCAL_CATEGORIES, localOffices } from "../local/offices";
import { DIRECTORY_AS_OF, DIRECTORY_CENSUS_URL, GOVERNMENT_TYPES, countyBoard, countyGovernment, governmentSummary, governmentType, governmentsHref, loadGovernments, searchGovernments } from "../local/governments";
import { KY_BALLOT_SOURCES, KY_BALLOT_CHECKED, kyBallot, type KyFinance } from "../site/ky-ballot";
import { generalResult, KY_ELECTION_CALENDAR, KY_FEDERAL_RACES, primaryResults } from "../site/certified-results";
import { winnerName } from "../tv/results-gate";
import { ELECTION_OFFICE_SOURCE, isStateCode, stateConfig } from "../states";
import { chamberFromRaceId, stateFromRaceId, yearFromRaceId } from "./routing";
import { pageRefreshAsOf, readIngestRefreshedAt } from "./freshness";
import { canonicalUrl, humanRaceTitle } from "./polish";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const KINDS = ["president", "vice_president", "congress"] as const;
type Kind = (typeof KINDS)[number];

function integer(value: unknown, key: string, min: number, max: number): { ok: true; value: number | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) return { ok: false, message: `${key} must be an integer from ${min} to ${max}` };
  return { ok: true, value };
}

function text(value: unknown, key: string): { ok: true; value: string | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 80) return { ok: false, message: `${key} must be a short, non-empty string` };
  return { ok: true, value: value.trim() };
}

function partyIs(control: string, wanted: string): boolean {
  const clean = (value: string) => {
    const word = normalizeName(value).replace(/s$/, "");
    return word === "democrat" ? "democratic" : word;
  };
  return clean(control) === clean(wanted);
}

function presidentView(row: President) {
  return {
    number: row.number,
    name: row.name,
    party: row.party,
    tookOffice: row.start,
    leftOffice: row.end ?? "still in office",
    vicePresidents: vicePresidentsOf(row).map((vp) => ({ name: vp.name, tookOffice: vp.start, leftOffice: vp.end ?? "still in office" })),
  };
}

function vicePresidentView(row: VicePresident) {
  return {
    number: row.number,
    name: row.name,
    party: row.party,
    tookOffice: row.start,
    leftOffice: row.end ?? "still in office",
    servedUnder: row.servedUnder,
  };
}

function chamberView(chamber: Chamber) {
  return {
    controllingParty: chamber.control ?? "none (no party had the most seats)",
    basis: chamber.basis,
    seats: seatsLine(chamber),
    note: chamber.controlNote ?? undefined,
  };
}

function congressView(row: CongressRow, now: Date) {
  const status = congressStatus(row, now);
  return {
    congress: `${ordinal(row.number)} Congress`,
    number: row.number,
    dates: `${row.start} to ${row.end}`,
    years: congressYears(row),
    status: status === "incoming" ? `incoming (starts ${row.start}${row.unofficial ? "; counts are unofficial until certified" : ""})` : status === "current" ? "sitting now" : "past",
    senate: chamberView(row.senate),
    house: chamberView(row.house),
    presidentAtStart: row.presidentAtStart ?? "none yet (before the first inauguration)",
    vicePresidentAtStart: row.vicePresidentAtStart ?? "none",
  };
}

function limitOf(input: Record<string, unknown>): { ok: true; value: number } | { ok: false; message: string } {
  const limit = integer(input.limit, "limit", 1, MAX_LIMIT);
  if (!limit.ok) return limit;
  return { ok: true, value: limit.value ?? DEFAULT_LIMIT };
}

function runUsHistory(input: Record<string, unknown>, root: string, now: Date): ToolOutput {
  const kind = input.kind;
  if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind)) return toolError(`kind must be one of ${KINDS.join(", ")}`);
  const name = text(input.name, "name");
  if (!name.ok) return toolError(name.message);
  const president = text(input.president, "president");
  if (!president.ok) return toolError(president.message);
  const party = text(input.party, "party");
  if (!party.ok) return toolError(party.message);
  const number = integer(input.number, "number", 1, 60);
  if (!number.ok) return toolError(number.message);
  const congress = integer(input.congress, "congress", 1, 120);
  if (!congress.ok) return toolError(congress.message);
  const year = integer(input.year, "year", 1789, 2100);
  if (!year.ok) return toolError(year.message);
  const officeLastYear = now.getUTCFullYear();
  const congressLastYear = yearOf(congresses().at(-1)?.end ?? "") - 1;
  if (year.value != null) {
    const lastYear = kind === "congress" ? congressLastYear : officeLastYear;
    if (year.value > lastYear) return toolError(`No records after ${lastYear}. These records cover only past and current ${kind === "congress" ? "Congresses" : "officeholders"}.`);
  }
  const limit = limitOf(input);
  if (!limit.ok) return toolError(limit.message);
  const chamber = input.chamber == null ? null : input.chamber === "senate" || input.chamber === "house" ? input.chamber : undefined;
  if (chamber === undefined) return toolError("chamber must be senate or house");

  const page = (hash: string): ChatSource => ({ title: "History: presidents and Congress — THE VOTE", url: `${root}/history#${hash}`, as_of: HISTORY_RETRIEVED_AT });
  const senateSource = HISTORY_SOURCES.senate;
  const houseSource = HISTORY_SOURCES.house;
  const kindValue = kind as Kind;

  if (kindValue === "president") {
    let rows: readonly President[] = presidents();
    if (name.value) rows = rows.filter((row) => nameMatches(row.name, name.value as string));
    if (number.value != null) rows = rows.filter((row) => row.number === number.value);
    if (year.value != null) rows = presidentsInYear(year.value).filter((row) => rows.includes(row));
    if (congress.value != null) {
      const start = congresses().find((c) => c.number === congress.value)?.start;
      const at = start ? presidentOn(start) : null;
      rows = rows.filter((row) => row.number === at?.number);
    }
    const shown = rows.slice(0, limit.value);
    return {
      ok: true,
      records: shown.length,
      sources: [page("presidents")],
      snippets: shown.map((row) => `${row.name} (${row.party}), ${ordinal(row.number)} president, ${row.start} to ${row.end ?? "now"}`),
      content: { kind: "president", presidents: shown.map(presidentView), matched: rows.length, truncated: rows.length > shown.length, note: "Grover Cleveland and Donald Trump each have two numbers." },
    };
  }

  if (kindValue === "vice_president") {
    let rows: readonly VicePresident[] = vicePresidents();
    if (name.value) rows = rows.filter((row) => nameMatches(row.name, name.value as string));
    if (number.value != null) rows = rows.filter((row) => row.number === number.value);
    if (year.value != null) rows = vicePresidentsInYear(year.value).filter((row) => rows.includes(row));
    if (president.value) {
      const matched = presidents().filter((row) => nameMatches(row.name, president.value as string));
      const allowed = new Set(matched.flatMap((row) => vicePresidentsOf(row).map((vp) => vp.number)));
      rows = rows.filter((row) => allowed.has(row.number));
    }
    const shown = rows.slice(0, limit.value);
    return {
      ok: true,
      records: shown.length,
      sources: [page("vice-presidents")],
      snippets: shown.map((row) => `${row.name} (${row.party}), ${ordinal(row.number)} vice president, ${row.start} to ${row.end ?? "now"}, under ${row.servedUnder.join(" and ")}`),
      content: {
        kind: "vice_president",
        vicePresidents: shown.map(vicePresidentView),
        matched: rows.length,
        truncated: rows.length > shown.length,
        note: "A vice president who left office, or who became president, can leave the office empty for a time. Gaps are not filled in.",
      },
    };
  }

  let rows: readonly CongressRow[] = congresses();
  if (congress.value != null) rows = rows.filter((row) => row.number === congress.value);
  if (year.value != null) rows = congressesInYear(year.value).filter((row) => rows.includes(row));
  if (party.value) {
    const wanted = party.value;
    const sides: Array<"senate" | "house"> = chamber ? [chamber] : ["senate", "house"];
    rows = rows.filter((row) => sides.every((side) => row[side].control != null && partyIs(row[side].control as string, wanted)));
  }
  const shown = rows.slice(0, limit.value);
  return {
    ok: true,
    records: shown.length,
    sources: [page("congress"), { title: senateSource.label, url: senateSource.url as string, as_of: HISTORY_RETRIEVED_AT }, { title: houseSource.label, url: houseSource.url as string, as_of: HISTORY_RETRIEVED_AT }],
    snippets: shown.map((row) => `${ordinal(row.number)} Congress (${congressYears(row)}): Senate ${row.senate.control ?? "no majority"}, House ${row.house.control ?? "no majority"}`),
    content: {
      kind: "congress",
      congresses: shown.map((row) => congressView(row, now)),
      matched: rows.length,
      truncated: rows.length > shown.length,
      note: "Senate control is as the Senate lists it for the whole Congress. House control is the party with the most seats in the initial election results. Read each note: control sometimes changed during a Congress.",
    },
  };
}

const OFFICES = ["governor"] as const;
const MAX_ROWS = 50;

function clean(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function canonicalParty(value: string): string {
  const word = clean(value).replace(/s$/, "");
  if (word === "democrat" || word === "democratic") return "democratic";
  return word;
}

function view(row: Governor & { name: string; party: string }) {
  return {
    name: row.name,
    office: "governor",
    state: row.state,
    stateName: row.stateName,
    seat: `Governor of ${row.stateName}`,
    party: row.party,
    ...(row.partyNote ? { partyNote: row.partyNote } : {}),
    currentTermStart: row.termStart,
    inOfficeSince: row.inOfficeSince,
    currentTermEndsYear: row.termEndsYear,
    checkedAgainst: row.verifiedBy,
    sourceUrl: row.sources[0]?.url ?? GOVERNORS_SOURCE.url,
  };
}

function sourcesFor(rows: readonly Governor[], asOf: string): ChatSource[] {
  const sources: ChatSource[] = [];
  for (const row of rows) {
    for (const source of row.sources) sources.push({ title: source.title, url: source.url, as_of: asOf });
  }
  if (rows.length !== 1) sources.unshift({ title: `Governors — ${GOVERNORS_SOURCE.name}`, url: GOVERNORS_SOURCE.url, as_of: asOf });
  return sources;
}

function runStateExecutives(input: Record<string, unknown>, ctxState: string | undefined): ToolOutput {
  const office = input.office == null ? "governor" : input.office;
  if (typeof office !== "string" || !(OFFICES as readonly string[]).includes(office.toLowerCase())) {
    return {
      ok: true,
      records: 0,
      sources: [],
      snippets: [],
      content: { governors: [], note: `No records for ${String(office).slice(0, 60)}. This tool covers governors only. Do not guess who holds that office or their party.` },
    };
  }
  const state = input.state == null ? null : typeof input.state === "string" && isPostalState(input.state.trim().toUpperCase()) ? input.state.trim().toUpperCase() : undefined;
  if (state === undefined) return toolError("state must be a two-letter postal code");
  const name = input.name == null ? null : typeof input.name === "string" && input.name.trim().length > 0 && input.name.length <= 80 ? clean(input.name) : undefined;
  if (name === undefined) return toolError("name must be a short, non-empty string");
  const party = input.party == null ? null : typeof input.party === "string" && input.party.trim().length > 0 && input.party.length <= 80 ? canonicalParty(input.party) : undefined;
  if (party === undefined) return toolError("party must be a short, non-empty string");

  let rows: readonly Governor[] = governors();
  const wanted = state ?? (name == null && party == null ? ctxState ?? null : null);
  if (wanted) rows = rows.filter((row) => row.state === wanted);
  if (name) rows = rows.filter((row) => row.name != null && clean(row.name).includes(name));
  if (party) rows = rows.filter((row) => row.party != null && canonicalParty(row.party) === party);
  if (!wanted && name == null && party == null) return toolError("Pass a state (two-letter postal code), a name or a party.");

  const withRecords = rows.filter(hasGovernorRecord);
  const gaps = rows.filter((row) => !hasGovernorRecord(row));
  const shown = withRecords.slice(0, MAX_ROWS);
  const asOf = GOVERNORS_AS_OF;
  const stateLabel = wanted ? stateName(wanted) : null;
  return {
    ok: true,
    records: shown.length,
    sources: shown.length > 0 ? sourcesFor(shown, asOf) : [],
    snippets: shown.map((row) => `${row.name} — Governor of ${row.stateName}, ${row.party}`),
    content: {
      governors: shown.map(view),
      matched: withRecords.length,
      gaps: gaps.map((row) => `${row.stateName}: no verified governor record`),
      asOf,
      note:
        shown.length === 0
          ? `No governor record matched${stateLabel ? ` for ${stateLabel}` : ""}. Say you do not have that record. Do not guess.`
          : `${GOVERNORS_NOTE} Party is as the National Governors Association lists it.`,
      ...(wanted ? { state: wanted, stateName: stateLabel } : {}),
    },
  };
}


const LIST_DEFAULT = 20;
const LIST_STATE_DEFAULT = 80;
const LIST_MAX = 80;
const SEARCH_DEFAULT = 10;
const SEARCH_MAX = 15;
const MAX_RACES_SCANNED = 40;
const MAX_SOURCES = 8;
const GOV_DEFAULT = 8;
const GOV_MAX = 10;

export type ToolContext = {
  repo: ApiRepository;
  env: Record<string, string | undefined>;
  now: Date;
  root: string;
  cycle?: number;
  state?: string;
  zip?: string;
  lookupZip?: (zip: string) => Promise<ZipDistrictHit | null>;
  raceId?: string;
  office?: Race["office"];
};

type ToolOutput =
  | { ok: true; records: number; sources: ChatSource[]; snippets: string[]; content: Record<string, unknown>; }
  | { ok: false; unavailable: boolean; message: string };

type ToolSpec = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (input: Record<string, unknown>, ctx: ToolContext) => Promise<ToolOutput>;
  staticData?: true;
};

async function lookupZip(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const zip = typeof input.zip === "string" ? input.zip.match(/^(\d{5})(?:-\d{4})?$/)?.[1] : null;
  if (!zip) return toolError("Use five ZIP digits.");
  try {
    const result = await (ctx.lookupZip ?? censusZipDistricts)(zip);
    const hit = result && isStateCode(result.state) ? result : null;
    const source = pageSource("U.S. Census Bureau", "https://tigerweb.geo.census.gov/", "unknown");
    const districts = hit?.districts ?? [];
    const split = districts.length > 1;
    return ok(hit ? 1 : 0, [source], [], {
      zip, state: hit?.state ?? null, districts, split, source,
      ...(split ? { note: "Enter a street address in the official voter lookup." } : {}),
    });
  } catch {
    return toolError("ZIP lookup unavailable.");
  }
}

const tools: readonly ToolSpec[] = [
  { ...schemas.lookup_zip, staticData: true, run: lookupZip },
  { ...schemas.list_races, run: listRaces },
  { ...schemas.get_race, run: getRace },
  { ...schemas.search_candidates, run: searchCandidates },
  { ...schemas.get_candidate, run: getCandidate },
  { ...schemas.list_filings, run: listFilings },
  { ...schemas.get_coverage, run: getCoverage },
  { ...schemas.get_freshness, run: getFreshness },
  { ...schemas.list_officeholders, staticData: true, run: listOfficeholders },
  { ...schemas.get_incoming_congress, staticData: true, run: getIncomingCongress },
  { ...schemas.get_local_offices, staticData: true, run: getLocalOffices },
  { ...schemas.get_local_governments, staticData: true, run: getLocalGovernments },
  { ...schemas.get_state_executives, staticData: true, run: async (input, ctx) => runStateExecutives(input, ctx.state) },
  { ...schemas.get_us_history, staticData: true, run: async (input, ctx) => runUsHistory(input, ctx.root, ctx.now) },
  { ...schemas.get_kentucky_ballot, staticData: true, run: getKentuckyBallot },
];

export const CHAT_TOOL_SPECS = tools.map((tool) => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema }));

export async function executeChatTool(
  name: string,
  input: unknown,
  ctx: ToolContext,
): Promise<ToolOutput> {
  const tool = tools.find((item) => item.name === name);
  if (!tool) {
    return { ok: false, unavailable: false, message: `Unknown tool ${name}` };
  }
  const record = asRecord(input);
  if (!record) {
    return { ok: false, unavailable: false, message: "Tool input must be an object" };
  }
  if (tool.staticData) return tool.run(record, ctx);
  const refreshPromise = readIngestRefreshedAt(ctx.repo);
  const result = await tool.run(record, ctx);
  if (!result.ok) return result;
  const refresh = await refreshPromise;
  const sources = result.sources.map((source) => ({ ...source, as_of: pageRefreshAsOf(refresh, source.as_of, ctx.now) }));
  return { ...result, sources, content: stampAsOfFields(result.content, refresh, ctx.now) as Record<string, unknown> };
}

async function listRaces(
  input: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolOutput> {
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
  try {
    const groups = await Promise.all(cycles.map((year) => ctx.repo.listRacesByCycle(year)));
    const stored = visibleRaces(groups.flat());
    const listed = appendExpectedRaces(stored, cycles, { state: stateValue, office: officeValue });
    const races = listed
      .filter((race) => {
        if (stateValue && race.state !== stateValue) return false;
        if (officeValue && race.office !== officeValue) return false;
        return true;
      })
      .sort((a, b) => upcomingRaceRank(a) - upcomingRaceRank(b) || a.raceId.localeCompare(b.raceId))
      .slice(0, limit.value)
      .map(chatRace);
    const sources = races.flatMap((race) => sourcesForRace(race, ctx.root));
    return ok(races.length, sources, races.map(raceSnippet), {
      cycles,
      cycleCalendar: cycles.map(cycleCalendar),
      races,
      coverage: {
        scope: FORM2_SCOPE,
        filingsSoFarOnly: true,
        scopeNote: FORM2_SCOPE_NOTE,
        house: houseCoverageForRaces(listed, cycles, stateValue),
      },
      sources: sources.slice(0, MAX_SOURCES),
    });
  } catch (error) {
    return unavailable("listRacesByCycle", error);
  }
}

async function listLockedRace(ctx: ToolContext, cycles: number[]): Promise<ToolOutput> {
  const raceId = ctx.raceId;
  if (!raceId) return toolError("raceId is invalid");
  try {
    const race = await loadVisibleRace(ctx.repo, raceId);
    const year = cycles[0];
    const visible =
      race &&
      raceInYear(race, year) &&
      (!ctx.office || race.office === ctx.office)
        ? [chatRace(race)]
        : [];
    const sources = visible.flatMap((item) => sourcesForRace(item, ctx.root));
    return ok(visible.length, sources, visible.map(raceSnippet), {
      cycles,
      cycleCalendar: cycles.map(cycleCalendar),
      races: visible,
      coverage: { scope: FORM2_SCOPE, filingsSoFarOnly: true, scopeNote: FORM2_SCOPE_NOTE, house: [] },
      sources: sources.slice(0, MAX_SOURCES),
    });
  } catch (error) {
    return unavailable("getRace", error);
  }
}

function raceInYear(race: Race, year: number | undefined): boolean {
  if (year == null) return true;
  if (race.cycle === year) return true;
  return race.raceId.startsWith(`${year}-`);
}

async function getRace(
  input: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolOutput> {
  const raceId = readId(input.raceId, "raceId");
  if (!raceId.ok) return toolError(raceId.message);
  const mismatch = contestMismatch(raceId.value, ctx);
  if (mismatch) return toolError(mismatch);
  try {
    const race = await loadVisibleRace(ctx.repo, raceId.value);
    if (!race) {
      return ok(0, [], [], { race: null, candidates: [], sources: [] });
    }
    const loaded = await loadPublicCandidates(ctx.repo, race.raceId);
    const candidates = ctx.raceId
      ? loaded
      : await withCrossContestFilings(ctx.repo, loaded, race);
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
  } catch (error) {
    return unavailable("getRace", error);
  }
}

async function searchCandidates(
  input: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolOutput> {
  const query = typeof input.query === "string" ? input.query.trim() : "";
  if (query.length < 2 || query.length > 80) {
    return toolError("query must be a string from 2 to 80 characters");
  }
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
  try {
    if (isResourceId(query)) {
      const stored = await ctx.repo.getCandidate(query);
      const direct = stored ? presentCandidate(stored) : null;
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

    const cycles = cycle.cycles;
    const matches: Array<{ candidate: PublicCandidate; race: Race | null }> = [];
    let scanned = 0;
    let truncated = false;
    for (const year of cycles) {
      const races = visibleRaces(await ctx.repo.listRacesByCycle(year));
      for (const race of races) {
        if (searchState && race.state !== searchState) continue;
        if (officeFilter && race.office !== officeFilter) continue;
        if (scanned >= MAX_RACES_SCANNED) {
          truncated = true;
          break;
        }
        scanned += 1;
        const candidates = await loadPublicCandidates(ctx.repo, race.raceId);
        for (const candidate of candidates) {
          if (!matchesCandidate(candidate, needle)) continue;
          matches.push({ candidate, race: chatRace(race) });
          if (matches.length >= limit.value) break;
        }
        if (matches.length >= limit.value) break;
      }
      if (truncated || matches.length >= limit.value) break;
    }
    const sources = matches.flatMap((match) => sourcesForCandidate(match.candidate, ctx.root));
    return ok(
      matches.length,
      sources,
      matches.map((match) => candidateSnippet(match.candidate)),
      { matches, scannedRaces: scanned, truncated, sources: sources.slice(0, MAX_SOURCES) },
    );
  } catch (error) {
    return unavailable("searchCandidates", error);
  }
}

async function getCandidate(
  input: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolOutput> {
  const candidateId = readId(input.candidateId, "candidateId");
  if (!candidateId.ok) return toolError(candidateId.message);
  try {
    const stored = await ctx.repo.getCandidate(candidateId.value);
    const candidate = stored ? presentCandidate(stored) : null;
    if (!candidate) {
      return ok(0, [], [], { candidate: null, race: null, sources: [] });
    }
    const mismatch = contestMismatch(candidate.raceId, ctx, true);
    if (mismatch) return toolError(mismatch);
    const race = await loadVisibleRace(ctx.repo, candidate.raceId);
    const sources = [...sourcesForCandidate(candidate, ctx.root), ...(race ? sourcesForRace(race, ctx.root) : [])];
    return ok(1, sources, [candidateSnippet(candidate)], {
      candidate,
      race: race ? chatRace(race) : null,
      sources: sources.slice(0, MAX_SOURCES),
    });
  } catch (error) {
    return unavailable("getCandidate", error);
  }
}

async function listFilings(
  input: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolOutput> {
  const candidateId = readId(input.candidateId, "candidateId");
  if (!candidateId.ok) return toolError(candidateId.message);
  try {
    const stored = await ctx.repo.getCandidate(candidateId.value);
    const candidate = stored ? presentCandidate(stored) : null;
    if (!candidate) {
      return ok(0, [], [], { candidate: null, filings: [], sources: [] });
    }
    const mismatch = contestMismatch(candidate.raceId, ctx, true);
    if (mismatch) return toolError(mismatch);
    const filings = collapseIdenticalFilings(await ctx.repo.listFilingsForCandidate(candidateId.value));
    const sources = [
      ...sourcesForCandidate(candidate, ctx.root),
      ...filings.flatMap((filing) => sourcesForFiling(filing, candidate.displayName, ctx.root)),
    ];
    return ok(
      1 + filings.length,
      sources,
      [candidateSnippet(candidate), ...filings.map((filing) => filingSnippet(filing, candidate.displayName))],
      { candidate, filings, sources: sources.slice(0, MAX_SOURCES) },
    );
  } catch (error) {
    return unavailable("listFilingsForCandidate", error);
  }
}

async function getFreshness(
  _input: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolOutput> {
  try {
    const watermark = await ctx.repo.getWatermark();
    if (!watermark) {
      return ok(0, [], [], {
        watermark: null,
        scope: FORM2_SCOPE,
        filingsSoFarOnly: true,
        scopeNote: FORM2_SCOPE_NOTE,
        refreshedAt: null,
        sources: [],
      });
    }
    const sources: ChatSource[] = [
      {
        title: "THE VOTE Form 2 ingest watermark",
        url: `${ctx.root}/sources`,
        as_of: watermark.updatedAt,
      },
    ];
    return ok(1, sources, [`Ingest watermark ${watermark.lastStatus}`], {
      watermark,
      scope: FORM2_SCOPE,
      filingsSoFarOnly: true,
      scopeNote: FORM2_SCOPE_NOTE,
      refreshedAt: watermark.updatedAt,
      sources,
    });
  } catch (error) {
    return unavailable("getWatermark", error);
  }
}

function fiftyState(input: Record<string, unknown>, ctx: ToolContext): { ok: true; value: ReturnType<typeof stateConfig> } | { ok: false; message: string } {
  const requested = readState(input.state);
  if (!requested.ok) return requested;
  const code = ctx.state ?? requested.value ?? (ctx.raceId ? stateFromRaceId(ctx.raceId) : null);
  if (!code) return { ok: false, message: "Pass a state: a two-letter postal code." };
  if (!isStateCode(code)) return { ok: false, message: "THE VOTE covers the 50 states. Pass one of their postal codes." };
  return { ok: true, value: stateConfig(code) };
}

function sectionPath(state: { code: string; slug: string }, section: "delegation" | "incoming"): string {
  return state.code === "KY" ? `/officeholders#${section === "incoming" ? "incoming" : "o-s"}` : `/states/${state.slug}#${section}`;
}

async function listOfficeholders(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const state = fiftyState(input, ctx);
  if (!state.ok) return toolError(state.message);
  const office = input.office == null ? null : input.office === "senate" || input.office === "house" ? input.office : undefined;
  if (office === undefined) return toolError("office must be senate or house");
  const district = input.district == null ? null : typeof input.district === "number" && Number.isInteger(input.district) && input.district >= 0 && input.district <= 60 ? input.district : undefined;
  if (district === undefined) return toolError("district must be an integer from 0 to 60");
  const delegation = delegationFor(state.value.code, ctx.now);
  const members = [...delegation.senators, ...delegation.representatives] .filter((member) => !office || member.office === office)
    .filter((member) => district == null || (member.office === "house" && (member.district ?? 0) === district))
    .map((member) => ({
      name: member.name,
      seat: seatLabel(member),
      office: member.office,
      district: member.district,
      party: member.party,
      termStart: member.termStart,
      termEnd: member.termEnd,
      url: member.url,
      socialMedia: socialLinks(member.social).map((link) => ({ network: link.network, handle: link.handle, url: link.href })),
      committees: assignmentsFor(member.bioguide).map((item) => ({
        committee: item.committee,
        subcommittee: item.subcommittee,
        role: item.role,
        chamber: item.chamber,
      })),
    }));
  const asOf = CONGRESS_SOURCE.retrievedAt;
  const sources: ChatSource[] = [
    { title: `${state.value.name} in Congress — THE VOTE`, url: `${ctx.root}${sectionPath(state.value, "delegation")}`, as_of: asOf },
    { title: `Members of Congress — ${CONGRESS_SOURCE.name}`, url: CONGRESS_SOURCE.href, as_of: asOf },
    { title: `Committee assignments (${COMMITTEE_SOURCE.congress}th Congress) — ${COMMITTEE_SOURCE.name}`, url: COMMITTEE_SOURCE.dataUrl, as_of: COMMITTEE_SOURCE.retrievedAt },
  ];
  return ok(
    members.length,
    sources,
    members.map((member) => `${member.name} — ${member.seat}, ${member.party}`),
    {
      state: state.value.code,
      stateName: state.value.name,
      members,
      vacantHouseDistricts: office === "senate" ? [] : delegation.vacantDistricts.filter((code) => district == null || Number(code) === district),
      retrievedAt: asOf,
      committeesNote: `Committee roles are ${COMMITTEE_SOURCE.congress}th Congress assignments as of ${COMMITTEE_SOURCE.retrievedAt.slice(0, 10)}. The ${INCOMING.congress}th Congress sets its own after Jan. 3, 2027.`,
      sources,
    },
  );
}

function incomingNote(statuses: string[]): string {
  const parts: string[] = [];
  if (statuses.includes("certified")) parts.push("Seats marked certified have a result certified by the state, named in each seat's source.");
  if (statuses.some((status) => status.startsWith("member-elect"))) parts.push("Members-elect are unofficial until their state certifies.");
  if (statuses.includes("continuing")) parts.push("Continuing senators' terms run past Jan. 3, 2027.");
  if (statuses.includes("pending")) parts.push("Seats with the result pending have no named winner.");
  parts.push("Nothing here is a projection.");
  return parts.join(" ");
}

async function getIncomingCongress(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const state = fiftyState(input, ctx);
  if (!state.ok) return toolError(state.message);
  const office = input.office == null ? null : input.office === "senate" || input.office === "house" ? input.office : undefined;
  if (office === undefined) return toolError("office must be senate or house");
  const district = input.district == null ? null : typeof input.district === "number" && Number.isInteger(input.district) && input.district >= 0 && input.district <= 60 ? input.district : undefined;
  if (district === undefined) return toolError("district must be an integer from 0 to 60");
  const incoming = incomingFor(state.value.code);
  const phase = incomingPhase(ctx.now);
  const seats = [...incoming.senators, ...incoming.representatives] .filter((seat) => !office || seat.office === office)
    .filter((seat) => district == null || (seat.office === "house" && (seat.district ?? 0) === district))
    .map((seat) => ({
      seat: incomingSeatLabel(seat),
      office: seat.office,
      district: seat.district,
      name: seat.name,
      party: seat.party,
      status: seat.status === "unofficial" ? "member-elect, unofficial until the state certifies" : seat.status,
      statusLabel: incomingStatusLabel(seat),
      certifiedOn: seat.certifiedOn ?? null,
      note: seat.note,
      source: incomingSource(seat.source)?.name ?? seat.source,
    }));
  const used = [...new Set(seats.map((seat) => seat.source))];
  const sources: ChatSource[] = [
    { title: `${state.value.name} ${INCOMING_HEADING} — THE VOTE`, url: `${ctx.root}${sectionPath(state.value, "incoming")}`, as_of: INCOMING.asOf },
    ...used.flatMap((name) => {
      const source = INCOMING_SOURCES.find((item) => item.name === name);
      return source ? [{ title: source.name, url: source.url ?? `${ctx.root}/officeholders`, as_of: INCOMING.asOf }] : [];
    }),
  ];
  return ok(
    seats.length,
    sources,
    seats.map((seat) => `${seat.name ?? "Result pending"} — ${seat.seat}${seat.party ? `, ${seat.party}` : ""} (${seat.statusLabel})`),
    {
      state: state.value.code,
      stateName: state.value.name,
      congress: INCOMING.congress,
      takesOfficeOn: INCOMING.convenes,
      phase: phase.phase,
      group: MEMBERS_ELECT_HEADING,
      seats,
      note: incomingNote(seats.map((seat) => seat.status)),
      asOf: INCOMING.asOf,
      sources,
    },
  );
}

async function getLocalOffices(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const state = fiftyState(input, ctx);
  if (!state.ok) return toolError(state.message);
  const category = input.category == null ? null : LOCAL_CATEGORIES.find((item) => item.id === input.category)?.id;
  if (category === undefined) return toolError(`category must be one of ${LOCAL_CATEGORIES.map((item) => item.id).join(", ")}`);
  const taxonomy = localOffices(state.value.code);
  const offices = (taxonomy?.offices ?? []) .filter((office) => !category || office.category === category)
    .map((office) => ({ category: office.category, name: office.name, note: office.note, onlyCounty: office.onlyCounty }));
  const sources: ChatSource[] = [
    { title: `${state.value.name} local offices — THE VOTE`, url: `${ctx.root}/states/${state.value.slug}#local`, as_of: "unknown" },
    { title: state.value.electionOffice.label, url: state.value.electionOffice.href, as_of: ELECTION_OFFICE_SOURCE.retrievedAt },
  ];
  return ok(
    offices.length,
    sources,
    offices.slice(0, 12).map((office) => `${office.name} (${office.category})`),
    {
      state: state.value.code,
      stateName: state.value.name,
      offices,
      inventory: "Elected Offices by State",
      countyBallots: "Not in the records yet.",
      electionOffice: state.value.electionOffice,
      sources,
    },
  );
}

async function getLocalGovernments(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const state = fiftyState(input, ctx);
  if (!state.ok) return toolError(state.message);
  const type = input.type == null ? "" : governmentType(typeof input.type === "string" ? input.type : "");
  if (type === null) return toolError(`type must be one of ${GOVERNMENT_TYPES.map((item) => item.id).join(", ")}`);
  const name = input.name == null ? "" : typeof input.name === "string" ? input.name.replace(/\s+/g, " ").trim() : null;
  if (name === null || name.length > 80) return toolError("name must be text of at most 80 characters");
  const limit = readLimit(input.limit, GOV_DEFAULT, GOV_MAX);
  if (!limit.ok) return toolError(limit.message);
  const loading = loadGovernments(state.value.code);
  const summary = governmentSummary(state.value.code);
  if (!loading || !summary) return toolError("The local government directory has no records for this state.");
  const directory = await loading;
  const requested = input.county == null ? "" : typeof input.county === "string" ? input.county.replace(/\s+/g, " ").trim() : null;
  if (requested === null || requested.length > 80) return toolError("county must be text of at most 80 characters");
  const wanted = requested.toLowerCase().replace(/[’']/g, "'");
  const county = requested
    ? (directory.file.counties.find((item) => item.toLowerCase() === wanted) ??
      directory.file.counties.find((item) => item.toLowerCase().replace(/ (county|parish|borough|census area|municipality)$/, "") === wanted.replace(/ (county|parish|borough|census area|municipality)$/, "")) ??
      null)
    : "";
  if (requested && county === null) {
    return toolError(`No county named "${requested}" in ${state.value.name}. Counties: ${directory.file.counties.slice(0, 12).join(", ")}${directory.file.counties.length > 12 ? ", …" : ""}.`);
  }
  const found = searchGovernments(directory, { q: name, county: county ?? "", type, pageSize: limit.value });
  const board = county ? countyBoard(directory, county) : null;
  const body = county ? countyGovernment(directory, county)?.body ?? null : null;
  const pageUrl = `${ctx.root}${governmentsHref(state.value.code, { q: name, county: county ?? "", type })}`;
  const sources: ChatSource[] = [
    { title: `${state.value.name} local governments — THE VOTE`, url: pageUrl, as_of: DIRECTORY_AS_OF },
    { title: "U.S. Census Bureau, Government Units Listing", url: DIRECTORY_CENSUS_URL, as_of: DIRECTORY_AS_OF },
  ];
  if (board) sources.push({ title: "WhoGoverns county government open data", url: "https://whogoverns.org/data", as_of: "unknown" });
  return ok(
    found.total,
    sources,
    found.items.slice(0, 6).map((item) => `${item.name} (${item.kind})`),
    {
      state: state.value.code,
      stateName: state.value.name,
      asOf: DIRECTORY_AS_OF,
      stateTotals: Object.fromEntries(summary.byType.map((item) => [item.id, item.count])),
      filters: { county: county || null, type: type || null, name: name || null },
      matches: found.total,
      shown: found.items.length,
      truncated: found.total > found.items.length,
      governments: found.items.map((item) => ({
        name: item.name,
        type: item.type,
        kind: item.kind,
        county: item.county,
        website: item.website,
        governingBody: item.body,
        dormant: item.dormant,
        partOf: item.parent,
        councilOffices: item.council ? item.council.groups.map((group) => (group.seats > 1 ? `${group.title} x${group.seats}` : group.title)) : null,
      })),
      countyBoard: county ? { county, governingBody: body, offices: board?.offices ?? null } : null,
      note: "A blank means the source did not report it. Office titles only; the records do not name the people who hold them.",
      sources,
    },
  );
}

async function getKentuckyBallot(input: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutput> {
  const name = typeof input.name === "string" ? input.name.trim().toLowerCase() : "";
  if (name && (name.length < 2 || name.length > 80)) return toolError("name must be 2 to 80 characters");
  const requested = typeof input.raceId === "string" ? input.raceId : null;
  const kentuckyRaces: readonly string[] = KY_FEDERAL_RACES;
  if (requested && !kentuckyRaces.includes(requested)) {
    return toolError("raceId must be 2026-senate-KY or 2026-house-KY-01 to 2026-house-KY-06.");
  }
  const pageRace = ctx.raceId && kentuckyRaces.includes(ctx.raceId) ? ctx.raceId : null;
  const raceIds = requested ? [requested] : name ? [...kentuckyRaces] : pageRace ? [pageRace] : [];
  if (raceIds.length === 0) return toolError("Pass a Kentucky raceId or a candidate name.");
  const state = stateConfig("KY");
  const certification = KY_ELECTION_CALENDAR.find((item) => /certif/i.test(item.label))?.date ?? null;
  const races = raceIds.flatMap((raceId) => {
    const ballot = kyBallot(raceId);
    if (!ballot) return [];
    const people = ballot.people.filter((person) => !name || person.name.toLowerCase().includes(name));
    if (people.length === 0) return [];
    const general = generalResult(raceId);
    const winner = winnerName(raceId);
    return [{
      raceId,
      title: raceId.includes("senate") ? "U.S. Senate, Kentucky" : `U.S. House, Kentucky District ${Number(raceId.slice(-2))}`,
      people: people.map((person) => ({
        name: person.name,
        party: person.party,
        role: person.role,
        holdsOffice: person.holdsOffice,
        money: person.finance ? ballotMoney(person.finance) : null,
      })),
      primaries: primaryResults(raceId).flatMap((result) => {
        const won = result.candidates.find((candidate) => candidate.winner);
        return won ? [{ party: result.party, winner: won.name, certified: result.certificationDate }] : [];
      }),
      general: winner
        ? { status: "won", winner, certified: general?.status === "certified" ? general.certificationDate : null }
        : general?.status === "pending"
          ? { status: "not certified yet", certificationDue: general.scheduledCertificationDate }
          : { status: "not certified yet", certificationDue: certification },
    }];
  });
  const sources: ChatSource[] = [
    ...races.map((race) => pageSource(race.title, `${ctx.root}/races/${race.raceId}`, KY_BALLOT_CHECKED)),
    ...races.flatMap((race) => race.people.flatMap((person) => {
      const money = person.money;
      return money ? [pageSource(`${money.source} — ${person.name}`, money.sourceUrl, money.through)] : [];
    })),
    { title: state.results.official.label, url: state.results.official.href, as_of: certification ?? KY_BALLOT_CHECKED },
  ];
  return ok(
    races.reduce((total, race) => total + race.people.length, 0),
    sources,
    races.flatMap((race) => race.people.map((person) => `${person.name} (${person.party}) — ${race.title}`)),
    { races, ballotChecked: KY_BALLOT_CHECKED, officialResults: state.results.official.href, sources: sources.slice(0, MAX_SOURCES) },
  );
}

function ballotMoney(finance: KyFinance) {
  return {
    raised: finance.receipts,
    spent: finance.disbursements,
    cashOnHand: finance.cash,
    debts: finance.debts,
    through: finance.coverageEnd,
    report: finance.report,
    source: finance.sourceLabel,
    sourceUrl: finance.sourceUrl,
  };
}

function ok(
  records: number,
  sources: ChatSource[],
  snippets: string[],
  content: Record<string, unknown>,
): ToolOutput {
  return { ok: true, records, sources: dedupeSources(sources).slice(0, MAX_SOURCES), snippets, content };
}

function toolError(message: string): ToolOutput {
  return { ok: false, unavailable: false, message };
}

function unavailable(operation: string, error: unknown): ToolOutput {
  logReadError(operation, error);
  return { ok: false, unavailable: true, message: "Filing records are unavailable." };
}

async function searchLockedRace(
  raceId: string,
  needle: string,
  limit: number,
  ctx: ToolContext,
): Promise<ToolOutput> {
  const race = await loadVisibleRace(ctx.repo, raceId);
  if (!race) {
    return ok(0, [], [], { matches: [], scannedRaces: 0, truncated: false, sources: [] });
  }
  const matches: Array<{ candidate: PublicCandidate; race: Race | null }> = [];
  const candidates = await loadPublicCandidates(ctx.repo, race.raceId);
  for (const candidate of candidates) {
    if (!matchesCandidate(candidate, needle)) continue;
    matches.push({ candidate, race: chatRace(race) });
    if (matches.length >= limit) break;
  }
  const sources = matches.flatMap((match) => sourcesForCandidate(match.candidate, ctx.root));
  return ok(matches.length, sources, matches.map((match) => candidateSnippet(match.candidate)), {
    matches,
    scannedRaces: 1,
    truncated: false,
    sources: sources.slice(0, MAX_SOURCES),
  });
}

async function getCoverage(
  input: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolOutput> {
  if (ctx.raceId) {
    return toolError("This page is one contest. Use get_race. Do not report House district coverage or another chamber.");
  }
  const cycle = resolveCycles(input, ctx);
  if (!cycle.ok) return toolError(cycle.message);
  const state = readState(input.state);
  if (!state.ok) return toolError(state.message);
  const stateValue = ctx.state ?? state.value;
  const cycles = cycle.cycles;
  try {
    const groups = await Promise.all(cycles.map((year) => ctx.repo.listRacesByCycle(year)));
    const visible = visibleRaces(groups.flat());
    const watermark = await ctx.repo.getWatermark();
    const house = houseCoverageForRaces(visible, cycles, stateValue);
    const sources: ChatSource[] = watermark
      ? [
          {
            title: "THE VOTE Form 2 ingest watermark",
            url: `${ctx.root}/sources`,
            as_of: watermark.updatedAt,
          },
        ]
      : [];
    return ok(house.length, sources, house.map(coverageSnippet), {
      scope: FORM2_SCOPE,
      filingsSoFarOnly: true,
      scopeNote: FORM2_SCOPE_NOTE,
      refreshedAt: watermark?.updatedAt ?? null,
      house,
      sources,
    });
  } catch (error) {
    return unavailable("getCoverage", error);
  }
}

function coverageSnippet(row: { cycle: number; state: string | null; districtsWithFilings: number; districtsTotal: number; }): string {
  const where = row.state ?? "the 50 states";
  return `${row.cycle} House, ${where}: ${row.districtsWithFilings} of ${row.districtsTotal} districts have Form 2 filings`;
}

function sourcesForRace(race: Race, root: string): ChatSource[] {
  const title = humanRaceTitle(race);
  const sources = [
    pageSource(title, `${root}/races/${encodeURIComponent(race.raceId)}`, race.updatedAt),
  ];
  const fec = externalSource(title, race.sourceUrl, race.updatedAt);
  if (fec) sources.push(fec);
  return sources;
}

function sourcesForCandidate(
  candidate: Pick<
    PublicCandidate,
    | "displayName"
    | "candidateId"
    | "updatedAt"
    | "sourceLoadedAt"
    | "sourceUrl"
    | "alternateFilings"
  >,
  root: string,
): ChatSource[] {
  const sources = [
    pageSource(
      candidate.displayName,
      `${root}/candidates/${encodeURIComponent(candidate.candidateId)}`,
      candidate.updatedAt ?? candidate.sourceLoadedAt,
    ),
  ];
  const fec = externalSource(candidate.displayName, candidate.sourceUrl, candidate.updatedAt ?? candidate.sourceLoadedAt);
  if (fec) sources.push(fec);
  for (const alternate of candidate.alternateFilings ?? []) {
    const id = alternate.fecCandidateId ?? alternate.candidateId;
    const extra = externalSource(
      `${candidate.displayName} (${id})`,
      alternate.sourceUrl,
      candidate.updatedAt ?? candidate.sourceLoadedAt,
    );
    if (extra) sources.push(extra);
  }
  return sources;
}

function sourcesForFiling(filing: Filing, displayName: string, root: string): ChatSource[] {
  const asOf = filing.retrievedAt ?? filing.updatedAt ?? filing.fecLoadTimestamp;
  const title = `FEC Form 2 — ${displayName.trim() || "Candidate"}`;
  const fec = externalSource(title, filing.sourceUrl, asOf);
  if (fec) return [fec];
  return [
    pageSource(
      title,
      `${root}/candidates/${encodeURIComponent(filing.candidateId)}`,
      asOf,
    ),
  ];
}

function pageSource(title: string, url: string, asOf: string | null): ChatSource {
  return { title: title.trim() || "THE VOTE record", url, as_of: asOf?.trim() || "unknown" };
}

function externalSource(
  title: string,
  url: string | null,
  asOf: string | null,
): ChatSource | null {
  if (!url || !/^https:\/\//i.test(url)) return null;
  return pageSource(title, url, asOf);
}

function stampAsOfFields(value: unknown, refresh: string | null, now: Date): unknown {
  if (Array.isArray(value)) return value.map((item) => stampAsOfFields(item, refresh, now));
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) {
    if (key === "as_of" && typeof child === "string") {
      next[key] = pageRefreshAsOf(refresh, child, now);
      continue;
    }
    next[key] = stampAsOfFields(child, refresh, now);
  }
  return next;
}

function dedupeSources(sources: readonly ChatSource[]): ChatSource[] {
  const seen = new Set<string>();
  const unique: ChatSource[] = [];
  for (const source of sources) {
    const key = canonicalUrl(source.url);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(source);
  }
  return unique;
}

function chatRace(race: Race): Race & ReturnType<typeof contestAnnotation> {
  return { ...race, ...contestAnnotation(race) };
}

export function modelToolContent(content: Record<string, unknown>): Record<string, unknown> {
  return shapeModelValue(content) as Record<string, unknown>;
}

function shapeModelValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shapeModelValue);
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  const hasPartyLabel = typeof record.partyLabel === "string";
  const shaped: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(record)) {
    if (
      hasPartyLabel &&
      (key === "partyLabel" || key === "partyCode" || key === "partyAffiliation")
    ) {
      continue;
    }
    if (key === "scopeNote" && typeof child === "string") {
      shaped.scopeNote = "Based on public FEC records. Filings so far are not a full ballot.";
      continue;
    }
    shaped[key] = shapeModelValue(child);
  }
  if (hasPartyLabel) shaped.party = partyPhrase(record);
  return shaped;
}

function partyPhrase(record: Record<string, unknown>): string {
  const label = typeof record.partyLabel === "string" ? record.partyLabel.trim() : "";
  const fromCode = typeof record.partyCode === "string" ? record.partyCode.trim() : "";
  const fromAffiliation =
    typeof record.partyAffiliation === "string" ? record.partyAffiliation.trim() : "";
  const code = fromCode || fromAffiliation;
  if (label && code && label.toUpperCase() !== code.toUpperCase()) return `${label} (${code})`;
  return label || code || "Affiliation not reported";
}

function raceSnippet(race: Race): string {
  return humanRaceTitle(race);
}

function candidateSnippet(candidate: PublicCandidate): string {
  const note = candidate.multiFilingNote ? ` ${candidate.multiFilingNote}` : "";
  return `${candidate.displayName} — ${partyPhrase(candidate)} (\`${candidate.candidateId}\`).${note}`;
}

function filingSnippet(_filing: Filing, displayName: string): string {
  return `FEC Form 2 — ${displayName.trim() || "Candidate"}`;
}

function matchesCandidate(candidate: PublicCandidate, needle: string): boolean {
  const haystack = [candidate.displayName, candidate.nameAsFiled ?? "", candidate.candidateId, candidate.fecCandidateId ?? ""] .join("\n")
    .toLowerCase();
  return haystack.includes(needle);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readId(
  value: unknown,
  key: string,
): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof value !== "string" || !isResourceId(value)) {
    return { ok: false, message: `${key} is invalid` };
  }
  return { ok: true, value };
}

function resolveCycles(
  input: Record<string, unknown>,
  ctx: ToolContext,
): { ok: true; cycles: number[] } | { ok: false; message: string } {
  if (input.cycle != null && input.year != null && input.cycle !== input.year) {
    return { ok: false, message: "year and cycle must match" };
  }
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
  if (ctx.cycle != null && year != null && year !== ctx.cycle) {
    return "Stay on the page year. Do not look up another election year.";
  }
  const office = chamberFromRaceId(raceId);
  if (ctx.office && office && office !== ctx.office && !sameState) {
    return "Stay on the page chamber. Do not look up another chamber.";
  }
  const state = stateFromRaceId(raceId);
  if (ctx.state && state && state !== ctx.state) {
    return "Stay on the page state. Do not look up another state.";
  }
  return null;
}

function readCycle(
  value: unknown,
): { ok: true; value: number | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return { ok: false, message: "cycle must be an integer from 1980 to 2100" };
  }
  const parsed = parseCycle(String(value));
  if (parsed == null) {
    return { ok: false, message: "cycle must be an integer from 1980 to 2100" };
  }
  return { ok: true, value: parsed };
}

function readState(
  value: unknown,
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "string" || !isPostalState(value.trim().toUpperCase())) {
    return { ok: false, message: "state must be a two-letter postal code" };
  }
  return { ok: true, value: value.trim().toUpperCase() };
}

function readOffice(
  value: unknown,
): { ok: true; value: Race["office"] | null } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: null };
  if (value === "president" || value === "senate" || value === "house") {
    return { ok: true, value };
  }
  return { ok: false, message: "office must be president, senate, or house" };
}

function readLimit(
  value: unknown,
  fallback: number,
  max: number,
): { ok: true; value: number } | { ok: false; message: string } {
  if (value == null) return { ok: true, value: fallback };
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > max) {
    return { ok: false, message: `limit must be an integer from 1 to ${max}` };
  }
  return { ok: true, value };
}
