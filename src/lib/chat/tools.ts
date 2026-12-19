import { censusZipDistricts, type ZipDistrictHit } from "../geo/zip-districts";
import { buildRoster } from "./roster";
import type { ApiRepository } from "../api/deps";
import { contestAnnotation, cycleCalendar, upcomingRaceRank } from "../data/calendar";
import { FORM2_SCOPE, FORM2_SCOPE_NOTE, houseCoverageForRaces } from "../data/coverage";
import { appendExpectedRaces } from "../data/expected-races";
import { withCrossContestFilings } from "../data/cross-filings";
import { collapseIdenticalFilings } from "../data/filings";
import { cyclesFromEnv, parseCycle } from "../data/cycles";
import { isPostalState } from "../data/states";
import { logReadError } from "../data/read";
import {
  loadPublicCandidates,
  loadVisibleRace,
  presentCandidate,
  visibleRaces,
  type PublicCandidate,
} from "../data/view";
import type { Filing, Race } from "../types";
import { isResourceId } from "../api/ids";
import { assignmentsFor, COMMITTEE_SOURCE } from "../congress/committees";
import {
  INCOMING,
  INCOMING_HEADING,
  INCOMING_SOURCES,
  MEMBERS_ELECT_HEADING,
  incomingFor,
  incomingPhase,
  incomingSeatLabel,
  incomingSource,
  incomingStatusLabel,
} from "../congress/incoming";
import { CONGRESS_SOURCE, delegationFor, seatLabel } from "../congress/officeholders";
import { socialLinks } from "../congress/social";
import { LOCAL_CATEGORIES, localOffices } from "../local/offices";
import {
  DIRECTORY_AS_OF,
  DIRECTORY_CENSUS_URL,
  GOVERNMENT_TYPES,
  countyBoard,
  countyGovernment,
  governmentSummary,
  governmentType,
  governmentsHref,
  loadGovernments,
  searchGovernments,
} from "../local/governments";
import { runUsHistory, US_HISTORY_TOOL } from "./history-tool";
import { runStateExecutives, STATE_EXECUTIVES_TOOL } from "./executives-tool";
import { KY_BALLOT_SOURCES, KY_BALLOT_CHECKED, kyBallot, type KyFinance } from "../site/ky-ballot";
import { generalResult, KY_ELECTION_CALENDAR, KY_FEDERAL_RACES, primaryResults } from "../site/certified-results";
import { winnerName } from "../tv/results-gate";
import { ELECTION_OFFICE_SOURCE, isStateCode, stateConfig } from "../states";
import { chamberFromRaceId, stateFromRaceId, yearFromRaceId } from "./intent";
import { pageRefreshAsOf, readIngestRefreshedAt } from "./freshness";
import { canonicalUrl, humanRaceTitle } from "./polish";
import type { ChatSource } from "./types";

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

export type ToolOutput =
  | {
      ok: true;
      records: number;
      sources: ChatSource[];
      snippets: string[];
      content: Record<string, unknown>;
    }
  | { ok: false; unavailable: boolean; message: string };

type ToolSpec = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (input: Record<string, unknown>, ctx: ToolContext) => Promise<ToolOutput>;
  staticData?: true;
};

const officeSchema = {
  type: "string",
  enum: ["president", "senate", "house"],
};

const tools: readonly ToolSpec[] = [
  {
    name: "lookup_zip",
    staticData: true,
    description: "Find a ZIP's state and every matching congressional district.",
    inputSchema: { type: "object", properties: { zip: { type: "string" } }, required: ["zip"] },
    async run(input, ctx) {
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
    },
  },
  {
    name: "list_races",
    description:
      "List federal races. Pass a state, or office president. Do not call this without a state to list every Senate or House race. If the page context already includes a state, omit state and that state is used. Do not ask the visitor which state. An even-year state list includes every apportioned House district, including districts with no Form 2 filing (empty: true, candidates none), and a Senate race when that state's class is up. At-large is district 00 and only for a single-seat state. Multi-seat states do not include district 00. Off-cycle Senate seats and odd years are not invented. This is not a ranking. Omit cycle to use the public index year window. A state list defaults to 80 so the full slate fits. The result includes house coverage (districts with Form 2 filings out of apportioned districts; empty stubs are not counted) and cycleCalendar. A presidential race in a year that is not divisible by 4 has ballotRole out-of-cycle-presidential-filing. That is an early or out-of-cycle Form 2 filing, not a general election. Midterm onBallot is senate and house.",
    inputSchema: {
      type: "object",
      properties: {
        cycle: { type: "integer", description: "Election year on the filing." },
        state: { type: "string", description: "Two-letter postal code." },
        office: officeSchema,
        limit: {
          type: "integer",
          description: "Max races to return. Default 20, or 80 when a state is set. Max 80.",
        },
      },
    },
    run: listRaces,
  },
  {
    name: "get_race",
    description:
      "Get one race and its candidates by raceId, for example 2026-senate-CA or 2028-president. Coverage complete means the curated ballot. Other filings are not nominees. Missing filings do not mean no one filed. Incumbents are separate. Other unknown ids return no race. Candidates are alphabetical by display name. The same normalized name on this race is one row; multiFilingNote lists the other FEC ids and parties. Read ballotRole before calling a presidential race a general election.",
    inputSchema: {
      type: "object",
      properties: {
        raceId: { type: "string" },
      },
      required: ["raceId"],
    },
    run: getRace,
  },
  {
    name: "search_candidates",
    description:
      "Find stored candidates by a case-insensitive substring of display name, filed name, or candidate id. Not a ranking and not a full-text search of filings.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        cycle: { type: "integer" },
        state: { type: "string" },
        office: officeSchema,
        limit: { type: "integer" },
      },
      required: ["query"],
    },
    run: searchCandidates,
  },
  {
    name: "get_candidate",
    description: "Get one stored candidate and the race named on that row.",
    inputSchema: {
      type: "object",
      properties: {
        candidateId: { type: "string" },
      },
      required: ["candidateId"],
    },
    run: getCandidate,
  },
  {
    name: "list_filings",
    description:
      "List stored FEC Form 2 filings for one candidate, newest FEC load timestamp first. The order is chronology, not a ranking.",
    inputSchema: {
      type: "object",
      properties: {
        candidateId: { type: "string" },
      },
      required: ["candidateId"],
    },
    run: listFilings,
  },
  {
    name: "get_coverage",
    description:
      "How many House districts in a cycle have at least one stored FEC Form 2 filing, out of the apportioned district count. filingsSoFarOnly is always true: this is not a full ballot. Pass state to limit to one state. Omit state for the 50-state total plus each state that has a filing.",
    inputSchema: {
      type: "object",
      properties: {
        cycle: { type: "integer", description: "Election year. Omit to use the public index year window." },
        state: { type: "string", description: "Two-letter postal code. Omit for the national House total." },
      },
    },
    run: getCoverage,
  },
  {
    name: "get_freshness",
    description:
      "Read the fec-efile-form2 ingest watermark: lastLoadTimestamp, lastRunAt, lastStatus, updatedAt, and refreshedAt. watermark is null until a run has stored one. Scope is electronic Form 2 filings only.",
    inputSchema: {
      type: "object",
      properties: {},
    },
    run: getFreshness,
  },
  {
    name: "list_officeholders",
    description:
      "Current U.S. Senators and U.S. Representatives for one of the 50 states, from the public unitedstates/congress-legislators dataset (synced weekly). Returns name, seat, district (0 is at-large), party, term dates, official website, official social media accounts (X, Facebook, YouTube, Instagram), committee and subcommittee roles (Chair, Ranking Member and so on, from the Congress now in session), plus vacant House districts. Pass office to get only senate or house, and district for one House seat. This is who holds office now, not who is running.",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "string", description: "Two-letter postal code of one of the 50 states." },
        office: { type: "string", enum: ["senate", "house"] },
        district: { type: "integer", description: "House district number. 0 is at-large." },
      },
    },
    run: listOfficeholders,
    staticData: true,
  },
  {
    name: "get_incoming_congress",
    description:
      "Who will hold each U.S. Senate and House seat in the 120th Congress, which takes office Jan. 3, 2027, for one of the 50 states. Each seat has a status: certified (Kentucky, from the State Board of Elections), member-elect that is unofficial until the state certifies, continuing senator, or result pending. Never name a winner for a pending seat. Pass office to get only senate or house, and district for one House seat.",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "string", description: "Two-letter postal code of one of the 50 states." },
        office: { type: "string", enum: ["senate", "house"] },
        district: { type: "integer", description: "House district number. 0 is at-large." },
      },
    },
    run: getIncomingCongress,
    staticData: true,
  },
  {
    name: "get_local_offices",
    description:
      "The kinds of local offices voters elect in one of the 50 states (county, city, judicial, school and special districts), from the Elected Offices by State inventory. Office types only: no names of people and no county ballots. Also returns the state's official election website.",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "string", description: "Two-letter postal code of one of the 50 states." },
        category: { type: "string", enum: LOCAL_CATEGORIES.map((category) => category.id) },
      },
    },
    run: getLocalOffices,
    staticData: true,
  },
  {
    name: "get_local_governments",
    description:
      "Counties, cities, towns and townships, special districts and school districts in one of the 50 states, from the Census Bureau's Government Units Listing. Pass state, and optionally county (for example \"Fayette County\"), type (county, municipal, township, special, school) and name (part of a government's name). Returns counts by type, up to 10 matching governments (name, type, county, website, governing-body label, council office titles) and, when a county is named, that county's board offices. Government names and offices only: not the people who hold them, not election results and not who is running.",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "string", description: "Two-letter postal code of one of the 50 states." },
        county: { type: "string", description: "County name such as Fayette or Fayette County." },
        type: { type: "string", enum: GOVERNMENT_TYPES.map((type) => type.id) },
        name: { type: "string", description: "Part of the government's name, such as fire or Lexington." },
        limit: { type: "integer", description: `1 to ${GOV_MAX}. Default ${GOV_DEFAULT}.` },
      },
    },
    run: getLocalGovernments,
    staticData: true,
  },
  {
    ...STATE_EXECUTIVES_TOOL,
    run: async (input, ctx) => runStateExecutives(input, ctx.state),
    staticData: true,
  },
  {
    ...US_HISTORY_TOOL,
    run: async (input, ctx) => runUsHistory(input, ctx.root, ctx.now),
    staticData: true,
  },
  {
    name: "get_kentucky_ballot",
    description:
      "Kentucky's stored 2026 general-election ballot for the U.S. Senate or one U.S. House district: the nominees and write-ins with party, campaign money from FEC reports (raised, spent, cash on hand, debts, and the report's end date), certified primary winners, and the general-election certification status. Pass raceId (2026-senate-KY or 2026-house-KY-01 to -06) or a candidate name. Outside spending is not in this record. A general-election winner appears only once the site shows results.",
    inputSchema: {
      type: "object",
      properties: {
        raceId: { type: "string", description: "2026-senate-KY or 2026-house-KY-01 to 2026-house-KY-06." },
        name: { type: "string", description: "Part of a candidate's name." },
      },
    },
    run: getKentuckyBallot,
    staticData: true,
  },
];

export const CHAT_TOOL_SPECS = tools.map((tool) => ({
  name: tool.name,
  description: tool.description,
  inputSchema: tool.inputSchema,
}));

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
  const sources = result.sources.map((source) => ({
    ...source,
    as_of: pageRefreshAsOf(refresh, source.as_of, ctx.now),
  }));
  return {
    ...result,
    sources,
    content: stampAsOfFields(result.content, refresh, ctx.now) as Record<string, unknown>,
  };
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

  const limit = readLimit(
    input.limit,
    stateValue ? LIST_STATE_DEFAULT : LIST_DEFAULT,
    LIST_MAX,
  );
  if (!limit.ok) return toolError(limit.message);

  if (!stateValue && officeValue !== "president") {
    return toolError(
      "Pass a state, or set office to president. Do not list Senate or House races for every state.",
    );
  }
  const cycles = cycle.cycles;
  try {
    const groups = await Promise.all(
      cycles.map((year) => ctx.repo.listRacesByCycle(year)),
    );
    const stored = visibleRaces(groups.flat());
    const listed = appendExpectedRaces(stored, cycles, {
      state: stateValue,
      office: officeValue,
    });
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
      coverage: {
        scope: FORM2_SCOPE,
        filingsSoFarOnly: true,
        scopeNote: FORM2_SCOPE_NOTE,
        house: [],
      },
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
    const sources = matches.flatMap((match) =>
      sourcesForCandidate(match.candidate, ctx.root),
    );
    return ok(
      matches.length,
      sources,
      matches.map((match) => candidateSnippet(match.candidate)),
      {
        matches,
        scannedRaces: scanned,
        truncated,
        sources: sources.slice(0, MAX_SOURCES),
      },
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
    const sources = [
      ...sourcesForCandidate(candidate, ctx.root),
      ...(race ? sourcesForRace(race, ctx.root) : []),
    ];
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
    const filings = collapseIdenticalFilings(
      await ctx.repo.listFilingsForCandidate(candidateId.value),
    );
    const sources = [
      ...sourcesForCandidate(candidate, ctx.root),
      ...filings.flatMap((filing) =>
        sourcesForFiling(filing, candidate.displayName, ctx.root),
      ),
    ];
    return ok(
      1 + filings.length,
      sources,
      [
        candidateSnippet(candidate),
        ...filings.map((filing) => filingSnippet(filing, candidate.displayName)),
      ],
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
  const members = [...delegation.senators, ...delegation.representatives]
    .filter((member) => !office || member.office === office)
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
  const seats = [...incoming.senators, ...incoming.representatives]
    .filter((seat) => !office || seat.office === office)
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
  const offices = (taxonomy?.offices ?? [])
    .filter((office) => !category || office.category === category)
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
    {
      races,
      ballotChecked: KY_BALLOT_CHECKED,
      officialResults: state.results.official.href,
      sources: sources.slice(0, MAX_SOURCES),
    },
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
  return {
    ok: true,
    records,
    sources: dedupeSources(sources).slice(0, MAX_SOURCES),
    snippets,
    content,
  };
}

function toolError(message: string): ToolOutput {
  return { ok: false, unavailable: false, message };
}

function unavailable(operation: string, error: unknown): ToolOutput {
  logReadError(operation, error);
  return {
    ok: false,
    unavailable: true,
    message: "Filing records are unavailable.",
  };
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
    return toolError(
      "This page is one contest. Use get_race. Do not report House district coverage or another chamber.",
    );
  }
  const cycle = resolveCycles(input, ctx);
  if (!cycle.ok) return toolError(cycle.message);
  const state = readState(input.state);
  if (!state.ok) return toolError(state.message);
  const stateValue = ctx.state ?? state.value;
  const cycles = cycle.cycles;
  try {
    const groups = await Promise.all(
      cycles.map((year) => ctx.repo.listRacesByCycle(year)),
    );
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

function coverageSnippet(row: {
  cycle: number;
  state: string | null;
  districtsWithFilings: number;
  districtsTotal: number;
}): string {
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
  const fec = externalSource(
    candidate.displayName,
    candidate.sourceUrl,
    candidate.updatedAt ?? candidate.sourceLoadedAt,
  );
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
  return {
    title: title.trim() || "THE VOTE record",
    url,
    as_of: asOf?.trim() || "unknown",
  };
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
  const haystack = [
    candidate.displayName,
    candidate.nameAsFiled ?? "",
    candidate.candidateId,
    candidate.fecCandidateId ?? "",
  ]
    .join("\n")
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
