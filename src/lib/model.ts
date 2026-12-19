import { normalizeRegionId } from "./region";
import metadata from "../data/state-facts.json";
import { default as electionOffices } from "../../data/state-election-offices.json";
import { default as labels } from "../data/party-labels.json";
import { type VoterRepository } from "./store";
import { envText } from "./site";
export type FederalOffice = "president" | "senate" | "house";
export type Race = {
  raceId: string;
  office: FederalOffice;
  cycle: number | null;
  state: string | null;
  district: string | null;
  title: string;
  jurisdiction: string;
  sourceUrl: string | null;
  updatedAt: string | null;
  empty?: boolean;
  hasCandidates?: boolean;
  electionStage?: "primary" | "general" | "special" | "runoff" | null;
};
export type Candidate = {
  candidateId: string;
  raceId: string;
  displayName: string;
  nameAsFiled: string | null;
  office: FederalOffice;
  partyAffiliation: string | null;
  partyLabel?: string | null;
  fecCandidateId: string | null;
  sourceUrl: string | null;
  sourceLoadedAt: string | null;
  updatedAt: string | null;
};
export type Filing = {
  filingId: string;
  candidateId: string;
  raceId: string;
  formType: "F2";
  fecFilingId: string | null;
  imageNumber: string | null;
  filedAt: string | null;
  fecLoadTimestamp: string | null;
  sourceUrl: string | null;
  retrievedAt: string | null;
  updatedAt: string | null;
};
export type IngestWatermark = {
  source: "fec-efile-form2";
  lastLoadTimestamp: string | null;
  lastRunAt: string | null;
  lastStatus: "running" | "success" | "error";
  lastError: string | null;
  pagesFetched: number;
  filingsUpserted: number;
  skipped: number;
  updatedAt: string;
};

export function shouldPlayFilm(input: { tabHidden: boolean; heroOnScreen: boolean; }): boolean {
  return !input.tabHidden && input.heroOnScreen;
}
export type StateCode = keyof typeof metadata;
export const STATE_CODES: readonly StateCode[] = Object.keys(metadata) as StateCode[];
export type OfficialLink = { readonly href: string; readonly label: string; };
export type StateGuide = "full" | "federal";
type BaseStateConfig = {
  readonly code: StateCode;
  readonly name: string;
  readonly slug: string;
  readonly fips: string;
  readonly enabled: true;
  readonly guide: StateGuide;
  readonly houseDistricts: number;
  readonly timeZones: readonly [string, ...string[]];
  readonly displayTimeZone: string;
  readonly generalElection: string;
  readonly cycle: number;
  readonly electionOffice: OfficialLink;
  readonly voterInfo: OfficialLink;
  readonly mapHints: MapHints;
};
export type FullGuideCode = "KY";
export type FullStateConfig = BaseStateConfig & {
  readonly code: FullGuideCode;
  readonly guide: "full";
  readonly pollsClose: string;
  readonly results: { readonly live: OfficialLink; readonly official: OfficialLink; readonly sourceName: string; };
  readonly filings: { readonly name: string; readonly href: string; };
  readonly quickCounties: readonly string[];
  readonly map: { readonly districts: string; readonly counties: string; };
};
export type FederalStateConfig = BaseStateConfig & {
  readonly guide: "federal";
  readonly pollsClose: null;
  readonly results: null;
  readonly filings: null;
  readonly quickCounties: readonly [];
  readonly map: { readonly districts: string; readonly counties: null; };
};
export type StateConfig = FullStateConfig | FederalStateConfig;
export type MapHints = {
  readonly fitPad: number;
  readonly localLatitude: boolean;
  readonly compactLabelDistricts: readonly string[];
  readonly hideHouseLegend: boolean;
};
export const GENERIC_MAP_HINTS: MapHints = { fitPad: 20, localLatitude: false, compactLabelDistricts: [], hideHouseLegend: false };
const CYCLE = 2026;
const GENERAL_ELECTION = "2026-11-03";
const OFFICES = electionOffices.offices as Record<StateCode, string>;
export const ELECTION_OFFICE_SOURCE = {
  name: electionOffices.source,
  href: electionOffices.sourceUrl,
  retrievedAt: electionOffices.retrievedAt
} as const;

function federalState(code: StateCode): FederalStateConfig {
  const facts = metadata[code];
  const { name, seats, zones: [first, ...rest] } = facts;
  if (!first) throw new Error(`Missing time zone for ${code}`);
  const office = {
    href: OFFICES[code],
    label: `${name} official election website`
  };
  return {
    code,
    name,
    slug: code.toLowerCase(),
    fips: facts.fips,
    enabled: true,
    guide: "federal",
    houseDistricts: seats,
    timeZones: [first, ...rest],
    displayTimeZone: "display" in facts ? facts.display : first,
    pollsClose: null,
    generalElection: GENERAL_ELECTION,
    cycle: CYCLE,
    results: null,
    filings: null,
    quickCounties: [],
    electionOffice: office,
    voterInfo: office,
    map: {
      districts: `/geo/cd120/${code}.json`,
      counties: null
    },
    mapHints: GENERIC_MAP_HINTS
  };
}
const KENTUCKY: FullStateConfig = {
  ...federalState("KY"),
  code: "KY",
  guide: "full",
  pollsClose: "18:00",
  results: {
    live: { href: "https://vrsws.sos.ky.gov/liveresults/", label: "Election night results" },
    official: { href: "https://elect.ky.gov/results/2020-2029/Pages/2026.aspx", label: "State Board of Elections results" },
    sourceName: "KY State Board of Elections"
  },
  filings: { name: "Kentucky Secretary of State", href: "https://web.sos.ky.gov/candidatefilings/Default.aspx?id=3" },
  quickCounties: ["Jefferson", "Fayette", "Kenton", "Boone", "Warren", "Hardin"],
  electionOffice: { href: OFFICES.KY, label: "Kentucky State Board of Elections" },
  voterInfo: { href: "https://vrsws.sos.ky.gov/VIC/Default.aspx", label: "Kentucky Voter Information Center" },
  map: { districts: "/geo/cd120/KY.json", counties: "/geo/counties/KY.json" },
  mapHints: { fitPad: 4, localLatitude: true, compactLabelDistricts: ["03"], hideHouseLegend: true }
};
const guides: Partial<Record<StateCode, FullStateConfig>> = { KY: KENTUCKY };
export const STATES: Readonly<Record<StateCode, StateConfig>> = Object.fromEntries(STATE_CODES.map(code => [code, guides[code] ?? federalState(code)])) as Record<StateCode, StateConfig>;
export const DEFAULT_STATE = "KY" satisfies StateCode;

export function stateConfig(): FullStateConfig;

export function stateConfig(code: typeof DEFAULT_STATE): FullStateConfig;

export function stateConfig(code: StateCode): StateConfig;

export function stateConfig(code: StateCode = DEFAULT_STATE): StateConfig {
  return STATES[code];
}

export function isStateCode(value: string): value is StateCode {
  return Object.prototype.hasOwnProperty.call(STATES, value);
}

export function stateFromParam(value: string | string[] | undefined | null): StateCode | null {
  const raw = normalizeRegionId("state", Array.isArray(value) ? value[0] : value) ?? "";
  return isStateCode(raw) ? raw : null;
}

export function enabledStates(): StateConfig[] {
  return STATE_CODES.map(code => STATES[code]).filter(state => state.enabled);
}

export function fullGuideStates(): FullStateConfig[] {
  return enabledStates().filter((state): state is FullStateConfig => state.guide === "full");
}

export function hasFullGuide(state: StateConfig): state is FullStateConfig {
  return state.guide === "full";
}

export function federalRaceIds(state: Pick<StateConfig, "code" | "cycle" | "houseDistricts">, cycle = state.cycle): string[] {
  return [`${cycle}-senate-${state.code}`, ...houseDistrictCodes(state).map(district => `${cycle}-house-${state.code}-${district}`)];
}

export function isFederalRaceIdFor(state: Pick<StateConfig, "code" | "houseDistricts">, raceId: string): boolean {
  const match = /^\d{4}-(?:senate-([A-Z]{2})|house-([A-Z]{2})-(\d{2}))$/.exec(raceId);
  if (!match) return false;
  if (match[1]) return match[1] === state.code;
  return match[2] === state.code && houseDistrictCodes(state).includes(match[3]);
}

export function stateForFederalRaceId(raceId: string): StateConfig | null {
  const match = /^\d{4}-(?:senate|house)-([A-Z]{2})(?:-\d{2})?$/.exec(raceId);
  if (!match || !isStateCode(match[1])) return null;
  const state = STATES[match[1]];
  return isFederalRaceIdFor(state, raceId) ? state : null;
}

export function statePath(state: Pick<StateConfig, "slug">): string {
  return `/states/${state.slug}`;
}

export function mapHintsFor(postal: string): MapHints {
  return isStateCode(postal) ? STATES[postal].mapHints : GENERIC_MAP_HINTS;
}

export function houseDistrictDigitClass(state: Pick<StateConfig, "houseDistricts">): string | null {
  if (state.houseDistricts < 2 || state.houseDistricts > 9) return null;
  return `1-${state.houseDistricts}`;
}

export function mentionedHouseDistrict(message: string, state: Pick<StateConfig, "houseDistricts"> = stateConfig()): string | null {
  const digits = houseDistrictDigitClass(state);
  if (!digits) return null;
  const match = new RegExp(`\\bdistrict\\s+0?([${digits}])\\b`, "i").exec(message);
  return match?.[1] ?? null;
}
const INSTANT_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: stateConfig().displayTimeZone,
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "shortGeneric"
});

export function formatInstant(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return INSTANT_FORMAT.format(date);
}

export function partyCode(party: string | null | undefined): string | null {
  const code = party?.trim().toUpperCase() ?? "";
  return code.length > 0 ? code : null;
}

export function partyLabel(party: string | null | undefined, provided?: string | null): string {
  const explicit = provided?.trim() ?? "";
  if (explicit) return explicit;
  const code = partyCode(party);
  if (!code) return "Affiliation not reported";
  return (labels as Record<string, string>)[code] ?? code;
}
const WRITE_IN_LABEL = /^write[-\s]?in$/i;

export function collapseRepeatedParty(text: string): string {
  return text.replace(/\b([A-Z][a-z]+(?:-[A-Z][a-z]+)*)(?:\s+\1)+\s+\(([A-Za-z][A-Za-z0-9/]{1,8})\)/g, "$1 ($2)");
}

export function partyCue(labels: readonly string[]): string {
  const cleaned = labels.map(label => collapseRepeatedParty(label.trim())).filter(label => label.length > 0);
  const writeIn = cleaned.some(label => WRITE_IN_LABEL.test(label));
  const rest = cleaned.filter(label => !WRITE_IN_LABEL.test(label));
  if (writeIn && rest.length > 0) return `Write-in candidate (${rest.join(", ")})`;
  if (writeIn) return "Write-in candidate";
  if (cleaned.length === 0) return "Affiliation not reported";
  return collapseRepeatedParty(cleaned.join(" · "));
}

function partyTone(party: string | null | undefined): "democratic" | "republican" | "other" {
  const code = partyCode(party);
  if (code === "DEM" || code === "DFL") return "democratic";
  if (code === "REP") return "republican";
  return "other";
}

export function partyToneClass(party: string | null | undefined): string {
  const tone = partyTone(party);
  if (tone === "democratic") return "text-party-dem";
  if (tone === "republican") return "text-party-rep";
  return "text-muted";
}

export function fecCandidateLabel(id: string | null | undefined): string {
  const text = id?.trim() ?? "";
  if (!text) return "FEC candidate id not reported";
  return `FEC ${text}`;
}
const DAY_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const LONG_DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC"
});

export function longDayLabel(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(calendarDay(value));
  if (!match) return value;
  return LONG_DAY_FORMAT.format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}

export function calendarDay(value: string | Date, timeZone = stateConfig().displayTimeZone): string {
  const text = value instanceof Date ? value.toISOString() : value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
    return match?.[1] ?? text;
  }
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function dayLabel(value: string): string {
  const day = calendarDay(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return DAY_FORMAT.format(date);
}

export function ageLabel(value: string, now = new Date(), timeZone = stateConfig().displayTimeZone): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return dayLabel(value);
  const then = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = calendarDay(now, timeZone);
  const todayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!todayMatch) return dayLabel(value);
  const start = Date.UTC(Number(todayMatch[1]), Number(todayMatch[2]) - 1, Number(todayMatch[3]));
  const days = Math.round((start - then) / 86_400_000);
  if (days === 0) return "today";
  if (days > 0 && days < 14) return days === 1 ? "1 day ago" : `${days} days ago`;
  return dayLabel(value);
}
const STATE_NAMES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(metadata).map(([code, row]) => [code, row.name])),
  DC: "District of Columbia",
  PR: "Puerto Rico",
  VI: "U.S. Virgin Islands",
  AS: "American Samoa",
  GU: "Guam",
  MP: "Northern Mariana Islands"
};

export function stateName(postal: string): string {
  return STATE_NAMES[postal] ?? postal;
}

export function isPostalState(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(STATE_NAMES, value);
}

export function stateOptions(): Array<{ postal: string; name: string; }> {
  return Object.entries(STATE_NAMES).map(([postal, name]) => ({ postal, name })).sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function candidateStatesFromEnv(value = process.env.CANDATE_STATES): ReadonlySet<string> | undefined {
  if (!value?.trim()) return undefined;
  return new Set(value.split(",").map(state => state.trim().toUpperCase()).filter(Boolean));
}

export function includesCandidateState(states: ReadonlySet<string> | undefined, state: string | null): boolean {
  return states === undefined || state !== null && states.has(state);
}
const SINGLE_SEAT_POSTALS = new Set(["AK", "AS", "DC", "DE", "GU", "MP", "ND", "PR", "SD", "VI", "VT", "WY"]);
export const HOUSE_SEATS: Record<string, number> = Object.fromEntries(Object.entries(metadata).map(([code, row]) => [code, row.seats]));
export const HOUSE_SEATS_TOTAL = 435;

export function houseDistrictCodes(state: string | Pick<StateConfig, "houseDistricts">): string[] {
  const seats = typeof state === "string" ? HOUSE_SEATS[state] : state.houseDistricts;
  if (seats === 1) return ["00"];
  return Array.from({ length: seats ?? 0 }, (_, index) => String(index + 1).padStart(2, "0"));
}

export function isListedHouseDistrict(state: string | null | undefined, district: string | null | undefined): boolean {
  if (!state || !district) return false;
  if (houseDistrictCodes(state).includes(district)) return true;
  return isSingleSeat(state) && district === "00";
}
const HOUSE_ID = /^(\d{4})-house-([A-Z]{2})-(\d{2})$/;

export function isSingleSeat(state: string | null | undefined): boolean {
  return state != null && SINGLE_SEAT_POSTALS.has(state);
}

export function canonicalDistrict(state: string | null | undefined, district: string | null | undefined): string | null {
  if (!district) return district ?? null;
  if (isSingleSeat(state)) return "00";
  return district;
}

export function canonicalRaceId(raceId: string): string {
  const match = HOUSE_ID.exec(raceId);
  if (!match) return raceId;
  const district = canonicalDistrict(match[2], match[3]);
  return `${match[1]}-house-${match[2]}-${district}`;
}

function raceIdAliases(raceId: string): string[] {
  const canonical = canonicalRaceId(raceId);
  const match = HOUSE_ID.exec(canonical);
  if (!match || !isSingleSeat(match[2]) || match[3] !== "00") return [canonical];
  const legacy = `${match[1]}-house-${match[2]}-01`;
  return canonical === legacy ? [canonical] : [canonical, legacy];
}

function isBogusAtLargeDistrict(state: string | null | undefined, district: string | null | undefined): boolean {
  return districtCode(district) === "00" && !isSingleSeat(state);
}

function isBogusAtLargeRaceId(raceId: string): boolean {
  const match = HOUSE_ID.exec(raceId);
  if (!match?.[2] || !match[3]) return false;
  return isBogusAtLargeDistrict(match[2], match[3]);
}

export function isBogusAtLargeContest(race: {
  raceId?: string | null;
  office?: string | null;
  state?: string | null;
  district?: string | null;
}): boolean {
  if (race.office != null && race.office !== "house") return false;
  if (race.raceId && isBogusAtLargeRaceId(race.raceId)) return true;
  return isBogusAtLargeDistrict(race.state, race.district);
}

function districtCode(district: string | null | undefined): string | null {
  if (!district) return null;
  const trimmed = district.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  return trimmed.padStart(2, "0");
}

export function houseContestTitle(state: string, district: string): string {
  return `U.S. House, ${houseContestJurisdiction(state, district)}`;
}

export function houseContestJurisdiction(state: string, district: string): string {
  const name = stateName(state);
  if (district === "00" && isSingleSeat(state)) return `${name} at-large`;
  if (district === "00") return name;
  return `${name} District ${Number(district)}`;
}

export function contestFields(state: string, district: string | null) {
  const office = district === null ? "senate" : "house";
  const jurisdiction = district === null ? stateName(state) : houseContestJurisdiction(state, district);
  const title = `U.S. ${district === null ? "Senate" : "House"}, ${jurisdiction}`;
  return { office, state, district, title, jurisdiction } as const;
}

export function isPresidentialElectionYear(year: number): boolean {
  return year % 4 === 0;
}

export function isMidtermCycle(year: number): boolean {
  return year % 2 === 0 && !isPresidentialElectionYear(year);
}
type BallotRole = "presidential-general" | "out-of-cycle-presidential-filing" | "federal-contest";
type ContestAnnotation = { ballotRole: BallotRole; ballotNote: string | null; };
type CycleCalendar = {
  cycle: number;
  presidentialGeneralElection: boolean;
  midterm: boolean;
  onBallot: Array<"president" | "senate" | "house">;
  note: string | null;
};

export function cycleCalendar(cycle: number): CycleCalendar {
  const presidentialGeneralElection = isPresidentialElectionYear(cycle);
  return {
    cycle,
    presidentialGeneralElection,
    midterm: isMidtermCycle(cycle),
    onBallot: presidentialGeneralElection ? ["president", "senate", "house"] : ["senate", "house"],
    note: presidentialContestNote(cycle)
  };
}

export function contestAnnotation(race: Pick<Race, "office" | "cycle">): ContestAnnotation {
  if (race.office !== "president") {
    return { ballotRole: "federal-contest", ballotNote: null };
  }
  if (race.cycle != null && isPresidentialElectionYear(race.cycle)) {
    return { ballotRole: "presidential-general", ballotNote: null };
  }
  const cycle = race.cycle;
  return {
    ballotRole: "out-of-cycle-presidential-filing",
    ballotNote: cycle == null ? "This stored presidential race has no election year. It is not a general-election contest." : presidentialContestNote(cycle)
  };
}

export function upcomingRaceRank(race: Pick<Race, "office" | "cycle">): number {
  if (race.office === "president") {
    if (race.cycle != null && isPresidentialElectionYear(race.cycle)) return 0;
    return 3;
  }
  if (race.office === "senate") return 1;
  return 2;
}

function presidentialContestNote(cycle: number): string | null {
  if (isPresidentialElectionYear(cycle)) return null;
  if (isMidtermCycle(cycle)) {
    return `${cycle} is a midterm year. There is no presidential general election. A stored presidential Form 2 for this cycle is an early or out-of-cycle filing, not the general election.`;
  }
  return `${cycle} is not a presidential election year. A stored presidential Form 2 for this cycle is an early, odd-year, or out-of-cycle filing, not the general election.`;
}
type CandidateSignal = Pick<Race, "empty"> & { hasCandidates?: boolean; candidates?: readonly unknown[] | null; };

export function raceHasCandidates(race: CandidateSignal | null | undefined): boolean {
  if (!race) return false;
  if (race.hasCandidates === false) return false;
  if (race.empty === true) return false;
  if (Array.isArray(race.candidates) && race.candidates.length === 0) return false;
  return true;
}

export function signalRace<T extends Race>(race: T): T {
  if (raceHasCandidates(race)) return { ...race, hasCandidates: true };
  return { ...race, empty: true, hasCandidates: false };
}
const PLACEHOLDER = /^(?:n\/a|n\.a\.)$/i;
const INITIALS = /^(?:[A-Za-z]\.){1,4}$/;
const ROMAN = /^(?:II|III|IV|VI|VII|VIII|IX|XI|XII)$/i;
const SUFFIX: Record<string, string> = { JR: "Jr.", SR: "Sr." };
const PARTICLES = new Set(["van", "von", "de", "da", "di", "del", "della", "la", "le", "du"]);

export function isPlaceholderName(value: string | null | undefined): boolean {
  const text = value?.trim() ?? "";
  if (!text) return false;
  const tokens = text.split(/\s+/).filter(token => token.length > 0);
  return tokens.length > 0 && tokens.every(token => isPlaceholderToken(token));
}

export function normalizePersonName(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  const tokens = text.split(/\s+/).flatMap((token, index, all) => {
    const normalized = normalizeToken(token, index, all.length);
    return normalized ? [normalized] : [];
  });
  if (tokens.length === 0) return null;
  return tokens.join(" ");
}

export function normalizeFiledName(value: string | null | undefined): string | null {
  return normalizePersonName(value);
}

function isPlaceholderToken(token: string): boolean {
  const core = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
  return PLACEHOLDER.test(core);
}

function normalizeToken(token: string, index: number, count: number): string | null {
  const match = /^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/.exec(token);
  if (!match) return null;
  const [, lead, core, trail] = match;
  if (!core) return null;
  if (PLACEHOLDER.test(core)) return null;
  if (core.includes("-")) {
    const parts = core.split("-").flatMap(part => {
      const normalized = normalizeCore(part, index, count);
      return normalized ? [normalized] : [];
    });
    if (parts.length === 0) return null;
    return `${lead}${parts.join("-")}${trail}`;
  }
  const normalized = normalizeCore(core, index, count);
  if (!normalized) return null;
  return `${lead}${normalized}${trail}`;
}

function normalizeCore(core: string, index: number, count: number): string | null {
  if (!core || PLACEHOLDER.test(core)) return null;
  if (INITIALS.test(core)) return core.toUpperCase();
  if (hasMixedCase(core)) return core;
  if (core.includes("'")) {
    const parts = core.split("'").map(part => normalizeCore(part, index, count) ?? "");
    const joined = parts.join("'").replace(/^'+|'+$/g, "");
    return joined.length > 0 ? joined : null;
  }
  const letters = core.replace(/[^A-Za-z]/g, "");
  if (ROMAN.test(letters) && letters.length === core.length) return letters.toUpperCase();
  const suffix = SUFFIX[letters.toUpperCase()];
  if (suffix && (core.endsWith(".") || letters.length === core.length)) return suffix;
  const lower = core.toLowerCase();
  if (index > 0 && index < count - 1 && PARTICLES.has(lower)) return lower;
  if (letters.length > 0 && letters.length <= 2 && letters.toUpperCase() === letters) {
    return core.toUpperCase();
  }
  if (/^mc[a-z].+/i.test(lower) && lower.length > 3) {
    return `Mc${lower.charAt(2).toUpperCase()}${lower.slice(3)}`;
  }
  return titleCase(lower);
}

function hasMixedCase(value: string): boolean {
  return /[A-Z]/.test(value) && /[a-z]/.test(value);
}

function titleCase(lower: string): string {
  if (!lower) return lower;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function samePersonKey(candidate: Pick<Candidate, "raceId" | "displayName">): string | null {
  const tokens = personTokens(candidate.displayName);
  if (!tokens) return null;
  return `${candidate.raceId}|${tokens}`;
}

export function presidentialPersonKey(candidate: Pick<Candidate, "office" | "raceId" | "displayName">): string | null {
  if (candidate.office !== "president") return null;
  return samePersonKey(candidate);
}
type CollapsedCandidate = Candidate & { alternateFilings: Candidate[]; };

function collapseSamePerson(candidates: readonly Candidate[]): CollapsedCandidate[] {
  const groups = new Map<string, Candidate[]>();
  const passthrough: CollapsedCandidate[] = [];
  for (const candidate of candidates) {
    const key = samePersonKey(candidate);
    if (!key) {
      passthrough.push({ ...candidate, alternateFilings: [] });
      continue;
    }
    const group = groups.get(key);
    if (group) group.push(candidate);else groups.set(key, [candidate]);
  }
  const kept = [...passthrough];
  for (const group of groups.values()) {
    const keeper = pickKeeper(group);
    const alternateFilings = group.filter(candidate => candidate.candidateId !== keeper.candidateId).sort((a, b) => a.candidateId.localeCompare(b.candidateId));
    kept.push({ ...keeper, alternateFilings });
  }
  return kept;
}
type SamePersonDuplicatePlan = { raceId: string; personKey: string; keep: string; drop: string[]; };
type PresidentialDuplicatePlan = SamePersonDuplicatePlan;

function planSamePersonDuplicates(candidates: readonly Candidate[]): SamePersonDuplicatePlan[] {
  const groups = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const key = samePersonKey(candidate);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(candidate);else groups.set(key, [candidate]);
  }
  const plans: SamePersonDuplicatePlan[] = [];
  for (const [personKey, group] of groups) {
    if (group.length < 2) continue;
    const keeper = pickKeeper(group);
    plans.push({
      raceId: keeper.raceId,
      personKey,
      keep: keeper.candidateId,
      drop: group.filter(candidate => candidate.candidateId !== keeper.candidateId).map(candidate => candidate.candidateId).sort((a, b) => a.localeCompare(b))
    });
  }
  plans.sort((a, b) => a.personKey.localeCompare(b.personKey));
  return plans;
}

export function planPresidentialDuplicates(candidates: readonly Candidate[]): PresidentialDuplicatePlan[] {
  return planSamePersonDuplicates(candidates.filter(candidate => candidate.office === "president"));
}

function multiFilingNote(keeper: Candidate, alternates: readonly Candidate[]): string | null {
  if (alternates.length === 0) return null;
  const byParty = new Map<string, string[]>();
  for (const row of [keeper, ...alternates]) {
    const label = partyLabel(partyCode(row.partyAffiliation), row.partyLabel);
    const id = row.fecCandidateId?.trim() || row.candidateId;
    const list = byParty.get(label) ?? [];
    if (!list.includes(id)) list.push(id);
    byParty.set(label, list);
  }
  const parts = [...byParty.entries()].map(([label, ids]) => `${label} (${ids.join(", ")})`);
  if (byParty.size > 1) {
    return `Parties filed under multiple FEC ids: ${parts.join("; ")}.`;
  }
  return `Filed under multiple FEC ids: ${parts.join("; ")}.`;
}

function pickKeeper(group: readonly Candidate[]): Candidate {
  return [...group].sort((a, b) => {
    const byLoad = (b.sourceLoadedAt ?? "").localeCompare(a.sourceLoadedAt ?? "");
    if (byLoad !== 0) return byLoad;
    return a.candidateId.localeCompare(b.candidateId);
  })[0] as Candidate;
}

function personMatchKey(displayName: string): string | null {
  return personTokens(displayName);
}

function personTokens(displayName: string): string | null {
  const name = normalizePersonName(displayName);
  if (!name) return null;
  const tokens = name.toLowerCase().split(/\s+/).map(token => token.replace(/[^a-z]/g, "")).filter(token => token.length >= 2);
  if (tokens.length < 2) return null;
  return tokens.join(" ");
}
type ConsolidationResult = { dryRun: boolean; plans: PresidentialDuplicatePlan[]; copiedFilings: number; };

export async function consolidateSamePersonDuplicates(repo: VoterRepository, cycles: readonly number[], options: {
  apply: boolean;
  office?: FederalOffice | "all";
}): Promise<ConsolidationResult> {
  const office = options.office ?? "all";
  const plans: SamePersonDuplicatePlan[] = [];
  for (const cycle of cycles) {
    const races = await repo.listRacesByCycle(cycle);
    for (const race of races) {
      if (office !== "all" && race.office !== office) continue;
      const candidates = await repo.listCandidatesForRace(race.raceId);
      plans.push(...planSamePersonDuplicates(candidates));
    }
  }
  if (!options.apply) return { dryRun: true, plans, copiedFilings: 0 };
  const copiedFilings = await applyPlans(repo, plans);
  return { dryRun: false, plans, copiedFilings };
}

export async function consolidatePresidentialDuplicates(repo: VoterRepository, cycles: readonly number[], options: {
  apply: boolean;
}): Promise<ConsolidationResult> {
  const plans: PresidentialDuplicatePlan[] = [];
  for (const cycle of cycles) {
    const races = await repo.listRacesByCycle(cycle);
    for (const race of races) {
      if (race.office !== "president") continue;
      const candidates = await repo.listCandidatesForRace(race.raceId);
      plans.push(...planPresidentialDuplicates(candidates));
    }
  }
  if (!options.apply) return { dryRun: true, plans, copiedFilings: 0 };
  const copiedFilings = await applyPlans(repo, plans);
  return { dryRun: false, plans, copiedFilings };
}

async function applyPlans(repo: VoterRepository, plans: readonly SamePersonDuplicatePlan[]): Promise<number> {
  let copiedFilings = 0;
  for (const plan of plans) {
    for (const drop of plan.drop) {
      const filings = await repo.listFilingsForCandidate(drop);
      for (const filing of filings) {
        await repo.upsertFiling({ ...filing, candidateId: plan.keep });
        copiedFilings += 1;
      }
      await repo.markCandidateSuperseded(drop, plan.keep);
    }
  }
  return copiedFilings;
}
const MIN_CYCLE = 1980;
const MAX_CYCLE = 2100;

export function parseCycle(value: string): number | null {
  const parsed = Number(value.trim());
  if (!Number.isInteger(parsed) || parsed < MIN_CYCLE || parsed > MAX_CYCLE) {
    return null;
  }
  return parsed;
}

export function defaultCycles(now: Date = new Date()): number[] {
  const year = now.getUTCFullYear();
  const start = Math.max(MIN_CYCLE, year - 1);
  const end = Math.min(MAX_CYCLE, year + 6);
  const cycles: number[] = [];
  for (let cycle = start; cycle <= end; cycle += 1) {
    cycles.push(cycle);
  }
  return cycles;
}

export function cyclesFromEnv(env: Record<string, string | undefined> = process.env, now: Date = new Date()): number[] {
  const raw = envText(env.CANDATE_CYCLES);
  if (!raw) return defaultCycles(now);
  const cycles = new Set<number>();
  for (const part of raw.split(",")) {
    const parsed = parseCycle(part);
    if (parsed == null) continue;
    cycles.add(parsed);
  }
  return [...cycles].sort((a, b) => a - b);
}

export function resolveCycle(cycles: readonly number[], requested: string | undefined, now: Date = new Date()): number | null {
  if (cycles.length === 0) return null;
  const sorted = [...cycles].sort((a, b) => a - b);
  const parsed = requested == null ? null : parseCycle(requested);
  if (parsed != null && sorted.includes(parsed)) return parsed;
  const current = now.getUTCFullYear();
  if (sorted.includes(current)) return current;
  return sorted.reduce((best, year) => Math.abs(year - current) < Math.abs(best - current) ? year : best);
}

export function formatCycleList(cycles: readonly number[]): string {
  if (cycles.length === 0) return "none";
  const sorted = [...cycles].sort((a, b) => a - b);
  if (sorted.length === 1) return String(sorted[0]);
  const contiguous = sorted.every((year, index) => index === 0 || year === (sorted[index - 1] ?? year) + 1);
  if (contiguous) return `${sorted[0]}–${sorted[sorted.length - 1]}`;
  return sorted.join(", ");
}

function cycleFromRaceId(raceId: string): number | null {
  const match = /^(\d{4})-/.exec(raceId.trim());
  if (!match?.[1]) return null;
  return parseCycle(match[1]);
}

export function raceMatchesCycle(race: Pick<Race, "raceId" | "cycle">, cycle: number): boolean {
  if (race.cycle != null && race.cycle !== cycle) return false;
  const fromId = cycleFromRaceId(race.raceId);
  if (fromId != null && fromId !== cycle) return false;
  return true;
}

export function regularSenateClass(cycle: number): 1 | 2 | 3 | null {
  if (parseCycle(String(cycle)) == null) return null;
  if (cycle % 6 === 2) return 1;
  if (cycle % 6 === 4) return 2;
  if (cycle % 6 === 0) return 3;
  return null;
}
const CLASS_STATES: Record<1 | 2 | 3, readonly string[]> = {
  1: ["AZ", "CA", "CT", "DE", "FL", "HI", "IN", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NJ", "NM", "NY", "ND", "OH", "PA", "RI", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"],
  2: ["AL", "AK", "AR", "CO", "DE", "GA", "ID", "IL", "IA", "KS", "KY", "LA", "ME", "MA", "MI", "MN", "MS", "MT", "NE", "NH", "NJ", "NM", "NC", "OK", "OR", "RI", "SC", "SD", "TN", "TX", "VA", "WV", "WY"],
  3: ["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "MD", "MO", "NV", "NH", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "SC", "SD", "UT", "VT", "WA", "WI"]
};
const CLASS_SETS: Record<1 | 2 | 3, ReadonlySet<string>> = {
  1: new Set(CLASS_STATES[1]),
  2: new Set(CLASS_STATES[2]),
  3: new Set(CLASS_STATES[3])
};

export function statesInSenateClass(senateClass: 1 | 2 | 3): readonly string[] {
  return CLASS_STATES[senateClass];
}

export function senateSeatUp(state: string, cycle: number): boolean {
  const senateClass = regularSenateClass(cycle);
  if (senateClass == null) return false;
  return CLASS_SETS[senateClass].has(state);
}
type PersonFiling = {
  fecId: string | null;
  office: FederalOffice;
  state: string | null;
  district: string | null;
  raceId: string;
  writeIn: boolean;
  candidateId: string;
};
const WRITE_IN_CODE = new Set(["W", "WRI"]);

function isWriteInParty(code: string | null | undefined, label?: string | null): boolean {
  const normalized = (code ?? "").trim().toUpperCase();
  if (WRITE_IN_CODE.has(normalized)) return true;
  return /^write[-\s]?in$/i.test((label ?? "").trim());
}

function contestPlace(raceId: string, office: FederalOffice): {
  cycle: number | null;
  state: string | null;
  district: string | null;
  office: FederalOffice;
} {
  const cycleMatch = /^(\d{4})-/.exec(raceId);
  const cycle = cycleMatch ? Number(cycleMatch[1]) : null;
  const senate = /^\d{4}-senate-([A-Z]{2})$/.exec(raceId);
  if (senate?.[1]) return { cycle, state: senate[1], district: null, office: "senate" };
  const house = /^\d{4}-house-([A-Z]{2})-(\d{2})$/.exec(raceId);
  if (house?.[1] && house[2]) {
    return { cycle, state: house[1], district: house[2], office: "house" };
  }
  return { cycle, state: null, district: null, office };
}
type AlternateLike = { candidateId: string; fecCandidateId: string | null; partyCode: string | null; partyLabel: string; };
export type PersonRow = {
  candidateId: string;
  displayName: string;
  fecCandidateId: string | null;
  partyCode: string | null;
  partyLabel: string;
  raceId: string;
  office: FederalOffice;
  alternateFilings?: readonly AlternateLike[];
  filings?: readonly PersonFiling[];
  writeIn?: boolean;
  multiFiling?: boolean;
};

function personFilingsForRow(row: PersonRow): PersonFiling[] {
  const place = contestPlace(row.raceId, row.office);
  const rows: Array<AlternateLike & { raceId: string; }> = [{
    candidateId: row.candidateId,
    fecCandidateId: row.fecCandidateId,
    partyCode: row.partyCode,
    partyLabel: row.partyLabel,
    raceId: row.raceId
  }, ...(row.alternateFilings ?? []).map(alternate => ({ ...alternate, raceId: row.raceId }))];
  return dedupeFilings(rows.map(item => ({
    fecId: item.fecCandidateId,
    office: place.office,
    state: place.state,
    district: place.district,
    raceId: item.raceId,
    writeIn: isWriteInParty(item.partyCode, item.partyLabel),
    candidateId: item.candidateId
  })));
}

export function linkPersonFilings<T extends PersonRow>(rows: readonly T[]): T[] {
  const prepared = rows.map(row => {
    const place = contestPlace(row.raceId, row.office);
    const name = personMatchKey(row.displayName);
    const key = name ? `${place.cycle ?? ""}|${place.state ?? ""}|${name}` : null;
    const filings = row.filings && row.filings.length > 0 ? [...row.filings] : personFilingsForRow(row);
    return { row, key, filings };
  });
  const groups = new Map<string, PersonFiling[]>();
  for (const item of prepared) {
    if (!item.key) continue;
    const list = groups.get(item.key) ?? [];
    list.push(...item.filings);
    groups.set(item.key, list);
  }
  return prepared.map(item => {
    const filings = dedupeFilings(item.key ? groups.get(item.key) ?? item.filings : item.filings);
    const writeIn = filings.some(filing => filing.writeIn) || isWriteInParty(item.row.partyCode, item.row.partyLabel);
    return { ...item.row, filings, writeIn, multiFiling: filings.length > 1 };
  });
}

function dedupeFilings(filings: readonly PersonFiling[]): PersonFiling[] {
  const seen = new Set<string>();
  const unique: PersonFiling[] = [];
  for (const filing of filings) {
    const key = `${filing.raceId}|${filing.candidateId}|${filing.fecId ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(filing);
  }
  return unique.sort((a, b) => a.raceId.localeCompare(b.raceId) || (a.fecId ?? "").localeCompare(b.fecId ?? ""));
}
const SENATE_ID = /^(\d{4})-senate-([A-Z]{2})$/;
export type ExpectedRaceFilter = { state?: string | null; office?: FederalOffice | null; };

export function appendExpectedRaces(races: readonly Race[], cycles: readonly number[], filter: ExpectedRaceFilter = {}): Race[] {
  const byId = new Map<string, Race>();
  for (const race of races) {
    const raceId = canonicalRaceId(race.raceId);
    if (!listedHouseId(raceId)) continue;
    const current = byId.get(raceId);
    if (!current || current.empty === true && race.empty !== true) byId.set(raceId, race);
  }
  function add(cycle: number, state: string, district: string | null) {
    const raceId = buildRaceId({ cycle, state, district, office: district === null ? "senate" : "house" });
    if (!byId.has(raceId)) byId.set(raceId, contestStub(cycle, state, district));
  }
  const office = filter.office ?? null;
  if (office !== "president") {
    const states = filter.state ? [filter.state] : Object.keys(HOUSE_SEATS).sort();
    for (const cycle of cycles) {
      if (!onHouseBallot(cycle)) continue;
      for (const state of states) {
        if (HOUSE_SEATS[state] == null) continue;
        if (office == null || office === "house") {
          for (const district of houseDistrictCodes(state)) add(cycle, state, district);
        }
        if ((office == null || office === "senate") && senateSeatUp(state, cycle)) add(cycle, state, null);
      }
    }
  }
  return [...byId.values()].sort((a, b) => a.raceId.localeCompare(b.raceId));
}

export function expectedRaceById(raceId: string): Race | null {
  const canonical = canonicalRaceId(raceId);
  const house = HOUSE_ID.exec(canonical);
  if (house) {
    const [, year, state, district] = house;
    if (!onHouseBallot(Number(year)) || !houseDistrictCodes(state).includes(district)) return null;
    return contestStub(Number(year), state, district);
  }
  const senate = SENATE_ID.exec(canonical);
  if (!senate) return null;
  const [, year, state] = senate;
  const cycle = Number(year);
  const specialElection = state === "OH" && cycle === 2026;
  return specialElection || senateSeatUp(state, cycle) ? contestStub(cycle, state) : null;
}

function listedHouseId(raceId: string): boolean {
  const house = HOUSE_ID.exec(raceId);
  if (!house?.[2] || !house[3]) return true;
  return isListedHouseDistrict(house[2], house[3]);
}

function onHouseBallot(cycle: number): boolean {
  return parseCycle(String(cycle)) != null && cycle % 2 === 0;
}

function contestStub(cycle: number, state: string, district: string | null = null): Race {
  const contest = { cycle, ...contestFields(state, district) };
  return { raceId: buildRaceId(contest), ...contest, sourceUrl: fecContestSearchUrl(contest), updatedAt: null, empty: true };
}
type AlternateFiling = {
  candidateId: string;
  fecCandidateId: string | null;
  partyAffiliation: string | null;
  partyCode: string | null;
  partyLabel: string;
  sourceUrl: string | null;
};
export type PublicCandidate = Candidate & {
  partyCode: string | null;
  partyLabel: string;
  alternateFilings: AlternateFiling[];
  multiFilingNote: string | null;
  filings: PersonFiling[];
  writeIn: boolean;
  multiFiling: boolean;
};
type RaceLookup = { getRace(raceId: string): Promise<Race | null>; listCandidatesForRace(raceId: string): Promise<Candidate[]>; };

export function cleanCandidate(candidate: Candidate): Candidate | null {
  const displayName = normalizePersonName(candidate.displayName) ?? normalizePersonName(candidate.nameAsFiled);
  if (!displayName) return null;
  return {
    ...candidate,
    displayName,
    nameAsFiled: normalizeFiledName(candidate.nameAsFiled),
    partyAffiliation: partyCode(candidate.partyAffiliation),
    raceId: canonicalRaceId(candidate.raceId)
  };
}

export function presentCandidate(candidate: Candidate, alternates: readonly Candidate[] = alternateRows(candidate)): PublicCandidate | null {
  const cleaned = cleanCandidate(candidate);
  if (!cleaned) return null;
  const code = partyCode(cleaned.partyAffiliation);
  const label = partyLabel(code, cleaned.partyLabel);
  const cleanedAlternates = alternates.map(cleanCandidate).filter(row => row !== null);
  const alternateFilings = cleanedAlternates.map(toAlternate);
  const filings = personFilingsForRow({ ...cleaned, partyCode: code, partyLabel: label, alternateFilings });
  return {
    ...cleaned,
    partyAffiliation: code,
    partyCode: code,
    partyLabel: label,
    alternateFilings,
    multiFilingNote: multiFilingNote(cleaned, cleanedAlternates),
    filings,
    writeIn: filings.some(filing => filing.writeIn),
    multiFiling: filings.length > 1
  };
}

function presentRace(race: Race): Race {
  if (race.office !== "house" || !race.state || !race.district) {
    const raceId = canonicalRaceId(race.raceId);
    return raceId === race.raceId ? race : { ...race, raceId };
  }
  const district = canonicalDistrict(race.state, race.district) ?? race.district;
  const raceId = canonicalRaceId(race.raceId);
  if (district === race.district && raceId === race.raceId) return race;
  return {
    ...race,
    raceId,
    district,
    title: houseContestTitle(race.state, district),
    jurisdiction: houseContestJurisdiction(race.state, district),
    sourceUrl: rewriteDistrictParam(race.sourceUrl, district)
  };
}

export function visibleRaces(races: readonly Race[]): Race[] {
  const best = new Map<string, { presented: Race; original: Race; }>();
  for (const race of races) {
    const presented = presentRace(race);
    const current = best.get(presented.raceId);
    if (!current || preferRace(race, current.original)) {
      best.set(presented.raceId, { presented, original: race });
    }
  }
  return [...best.values()].map(item => item.presented).filter(race => listedContest(race)).sort((a, b) => a.raceId.localeCompare(b.raceId));
}

export async function loadVisibleRace(repo: Pick<RaceLookup, "getRace">, raceId: string): Promise<Race | null> {
  const ids = [...new Set([raceId, ...raceIdAliases(raceId)])];
  const rows: Race[] = [];
  for (const id of ids) {
    const row = await repo.getRace(id);
    if (row) rows.push(row);
  }
  if (rows.length === 0) return expectedRaceById(raceId);
  const preferred = rows.find(row => row.district === "00") ?? rows.find(row => row.raceId === canonicalRaceId(row.raceId)) ?? rows[0];
  if (!preferred) return null;
  const presented = presentRace(preferred);
  return listedContest(presented) ? presented : null;
}

export async function loadVisibleCandidates(repo: Pick<RaceLookup, "listCandidatesForRace">, raceId: string): Promise<Candidate[]> {
  const ids = raceIdAliases(canonicalRaceId(raceId));
  const groups = await Promise.all(ids.map(id => repo.listCandidatesForRace(id)));
  const cleaned = groups.flat().map(cleanCandidate).filter(row => row !== null);
  return sortCandidates(collapseSamePerson(cleaned));
}

export async function loadPublicCandidates(repo: Pick<RaceLookup, "listCandidatesForRace">, raceId: string): Promise<PublicCandidate[]> {
  const candidates = await loadVisibleCandidates(repo, raceId);
  return candidates.map(row => presentCandidate(row)).filter(row => row !== null);
}

function listedContest(race: Race): boolean {
  if (race.office !== "house") return true;
  return isListedHouseDistrict(race.state, race.district);
}

function preferRace(next: Race, current: Race): boolean {
  const nextFiled = raceHasCandidates(next);
  const currentFiled = raceHasCandidates(current);
  if (nextFiled !== currentFiled) return nextFiled;
  const nextAtLarge = next.district === "00";
  const currentAtLarge = current.district === "00";
  if (nextAtLarge !== currentAtLarge) return nextAtLarge;
  return (next.updatedAt ?? "") > (current.updatedAt ?? "");
}

export function sortCandidates<T extends Candidate>(candidates: readonly T[]): T[] {
  return [...candidates].sort((a, b) => {
    const byName = a.displayName.localeCompare(b.displayName, "en");
    if (byName !== 0) return byName;
    return a.candidateId.localeCompare(b.candidateId);
  });
}

function alternateRows(candidate: Candidate): Candidate[] {
  const extra = (candidate as CollapsedCandidate).alternateFilings;
  if (!Array.isArray(extra)) return [];
  return extra.filter(row => row && typeof row.candidateId === "string" && typeof row.displayName === "string");
}

function toAlternate(candidate: Candidate): AlternateFiling {
  const code = partyCode(candidate.partyAffiliation);
  return {
    candidateId: candidate.candidateId,
    fecCandidateId: candidate.fecCandidateId,
    partyAffiliation: code,
    partyCode: code,
    partyLabel: partyLabel(code, candidate.partyLabel),
    sourceUrl: candidate.sourceUrl
  };
}

function rewriteDistrictParam(sourceUrl: string | null, district: string): string | null {
  if (!sourceUrl) return null;
  try {
    const url = new URL(sourceUrl);
    if (url.searchParams.has("district")) url.searchParams.set("district", district);
    return url.toString();
  } catch {
    return sourceUrl;
  }
}
export const FORM2_SCOPE = "fec-efile-form2" as const;
export const FORM2_SCOPE_NOTE = "Counts are FEC Form 2 electronic filings stored so far, not a full ballot or a certified candidate list.";
export const filingScope = { scope: FORM2_SCOPE, filingsSoFarOnly: true, scopeNote: FORM2_SCOPE_NOTE } as const;
export type HouseCoverageRow = { cycle: number; state: string | null; districtsWithFilings: number; districtsTotal: number; };

export function houseCoverageForRaces(races: readonly Race[], cycles: readonly number[], state: string | null): HouseCoverageRow[] {
  const visible = visibleRaces(races);
  const rows: HouseCoverageRow[] = [];
  for (const cycle of cycles) {
    const house = visible.filter(race => race.office === "house" && raceMatchesCycle(race, cycle) && race.state && raceHasCandidates(race) && !isBogusAtLargeContest(race));
    if (state) {
      rows.push({
        cycle,
        state,
        districtsWithFilings: house.filter(race => race.state === state).length,
        districtsTotal: HOUSE_SEATS[state] ?? 0
      });
      continue;
    }
    const byState = new Map<string, number>();
    for (const race of house) {
      if (!race.state || HOUSE_SEATS[race.state] == null) continue;
      byState.set(race.state, (byState.get(race.state) ?? 0) + 1);
    }
    let filed = 0;
    for (const count of byState.values()) filed += count;
    rows.push({ cycle, state: null, districtsWithFilings: filed, districtsTotal: HOUSE_SEATS_TOTAL });
    for (const postal of [...byState.keys()].sort()) {
      rows.push({ cycle, state: postal, districtsWithFilings: byState.get(postal) ?? 0, districtsTotal: HOUSE_SEATS[postal] ?? 0 });
    }
  }
  return rows;
}
type RaceReader = {
  listRacesByCycle(cycle: number): Promise<Race[]>;
  listCandidatesForRace(raceId: string): Promise<import("./model").Candidate[]>;
};

export async function withCrossContestFilings(repo: RaceReader, candidates: PublicCandidate[], race: Race): Promise<PublicCandidate[]> {
  if (race.cycle == null || !race.state) return candidates;
  if (!candidates.some(row => row.writeIn || row.filings.some(filing => filing.writeIn))) {
    return candidates;
  }
  const cycle = race.cycle;
  const siblings = (await repo.listRacesByCycle(cycle)).filter(item => item.state === race.state && item.raceId !== race.raceId && raceMatchesCycle(item, cycle));
  const extra = (await Promise.all(siblings.map(item => loadPublicCandidates(repo, item.raceId)))).flat();
  const linked = linkPersonFilings([...candidates, ...extra]);
  const byId = new Map(linked.map(row => [row.candidateId, row]));
  return candidates.map(row => byId.get(row.candidateId) ?? row);
}

export async function raceCandidates(repo: RaceReader, race: Race, scoped = false) {
  const candidates = await loadPublicCandidates(repo, race.raceId);
  return scoped ? candidates : withCrossContestFilings(repo, candidates, race);
}

export function collapseIdenticalFilings(filings: readonly Filing[]): Filing[] {
  const ordered = [...filings].sort(byNewest);
  const seen = new Set<string>();
  const unique: Filing[] = [];
  for (const filing of ordered) {
    const key = duplicateKey(filing);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(filing);
  }
  return unique;
}

function byNewest(a: Filing, b: Filing): number {
  const byLoad = (b.fecLoadTimestamp ?? "").localeCompare(a.fecLoadTimestamp ?? "");
  if (byLoad !== 0) return byLoad;
  return b.filingId.localeCompare(a.filingId);
}

function duplicateKey(filing: Filing): string {
  const image = filing.imageNumber?.trim() ?? "";
  if (image) return `${filing.candidateId}|image|${image}`;
  return [filing.candidateId, filing.raceId, filing.formType, filing.fecLoadTimestamp ?? "", filing.filedAt ?? "", filing.sourceUrl ?? ""].join("|");
}
export const TABLE_KEYS = { partition: "pk", sort: "sk" } as const;
export const GSI1 = { name: "gsi1", partition: "gsi1pk", sort: "gsi1sk" } as const;
export const ENTITY_META_SK = "META";
export const FILING_SK_PREFIX = "FILING#";
export const INGEST_PK = "INGEST#F2";
export const INGEST_SK = "WATERMARK";
export const TOTALS_INGEST_PK = "INGEST#FEC_TOTALS";
export const CORRECTION_PK_PREFIX = "CORRECTION#";
export const CORRECTIONS_GSI_PK = "CORRECTIONS";

export function correctionGsiSk(createdAt: string, correctionId: string): string {
  return `${createdAt}#${correctionId}`;
}

export function racePk(raceId: string): string {
  return `RACE#${raceId}`;
}

export function candidatePk(candidateId: string): string {
  return `CAND#${candidateId}`;
}

function filingSk(filingId: string): string {
  return `${FILING_SK_PREFIX}${filingId}`;
}

export function cycleGsiPk(cycle: number): string {
  return `CYCLE#${cycle}`;
}

export function raceGsiSk(input: { office: FederalOffice; state: string | null; district: string | null; raceId: string; }): string {
  const state = input.state ?? "US";
  const district = input.district ?? "00";
  return `${input.office}#${state}#${district}#${input.raceId}`;
}

export function candidateGsiSk(candidateId: string): string {
  return `CAND#${candidateId}`;
}
export const entityKeys = {
  race: (id: string) => ({ pk: racePk(id), sk: ENTITY_META_SK }) as const,
  candidate: (id: string) => ({ pk: candidatePk(id), sk: ENTITY_META_SK }) as const,
  filing: (candidateId: string, filingId: string) => ({ pk: candidatePk(candidateId), sk: filingSk(filingId) })
};
export const OFFICE_ORDER: readonly FederalOffice[] = ["president", "senate", "house"];

export function racesByOffice(races: readonly Race[]): Array<{ office: FederalOffice; races: Race[]; }> {
  return groupOffices(OFFICE_ORDER, races);
}

function groupOffices(order: readonly FederalOffice[], races: readonly Race[]): Array<{ office: FederalOffice; races: Race[]; }> {
  return order.map(office => ({
    office,
    races: races.filter(race => race.office === office)
  })).filter(group => group.races.length > 0);
}

export function buildRaceId(input: { office: FederalOffice; cycle: number; state: string | null; district: string | null; }): string {
  if (input.office === "president") return `${input.cycle}-president`;
  if (input.office === "senate") return `${input.cycle}-senate-${input.state}`;
  return `${input.cycle}-house-${input.state}-${input.district}`;
}

export function fecContestSearchUrl(input: {
  office: FederalOffice;
  cycle: number;
  state: string | null;
  district: string | null;
}): string {
  const officeCode = input.office === "president" ? "P" : input.office === "senate" ? "S" : "H";
  const url = new URL("https://www.fec.gov/data/candidates/");
  url.searchParams.set("election_year", String(input.cycle));
  url.searchParams.set("office", officeCode);
  if (input.office !== "president" && input.state) {
    url.searchParams.set("state", input.state);
  }
  if (input.office === "house" && input.district) {
    url.searchParams.set("district", input.district);
  }
  return url.toString();
}
const RESOURCE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function isResourceId(value: string): boolean {
  return RESOURCE_ID.test(value);
}
export const API_VERSION = 1;
type Versioned<T> = T & { version: typeof API_VERSION; };
type Coverage = {
  scope: typeof FORM2_SCOPE;
  filingsSoFarOnly: true;
  scopeNote: string;
  refreshedAt: string | null;
  house: HouseCoverageRow[];
};
export type RaceListResponse = Versioned<{
  cycles: number[];
  races: Race[];
  nextCursor: string | null;
  refreshedAt: string | null;
  coverage: Coverage;
}>;
export type RaceResponse = Versioned<{ race: Race; candidates: PublicCandidate[]; refreshedAt: string | null; coverage: Coverage; }>;
export type CandidateResponse = Versioned<{ candidate: PublicCandidate; race: Race | null; }>;
export type FilingsResponse = Versioned<{ candidate: PublicCandidate; filings: Filing[]; }>;
export type FreshnessResponse = Versioned<Omit<Coverage, "house"> & { watermark: IngestWatermark | null; }>;
export type ZipLookupResponse = Versioned<{
  zip: string;
  year: number;
  state: string | null;
  districts: { district: string; raceId: string; }[];
  senateRaceId: string | null;
  raceIds: string[];
  races: Race[];
}>;
export type Preferences = { geography: PlaceSelection | null; issues: string[] | null; };

export function versioned<T extends object>(body: T): Versioned<T> {
  return { ...body, version: API_VERSION };
}
export type PlaceSelection = { state: string | null; year: number | null; zip: string | null; district: string | null; };

export function emptyPlace(): PlaceSelection {
  return { state: null, year: null, zip: null, district: null };
}

export function sanitizePlace(value: unknown): PlaceSelection {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const state = typeof record.state === "string" && /^[A-Za-z]{2}$/.test(record.state) ? record.state.toUpperCase() : null;
  const yearValue = typeof record.year === "number" ? record.year : Number(record.year);
  const year = Number.isInteger(yearValue) && yearValue >= 2020 && yearValue <= 2036 ? yearValue : null;
  const zip = typeof record.zip === "string" && /^\d{5}$/.test(record.zip) ? record.zip : null;
  const district = typeof record.district === "string" && /^\d{2}$/.test(record.district) ? record.district : null;
  return { state, year, zip, district };
}

export function hasPlace(place: PlaceSelection): boolean {
  return Boolean(place.state || place.year || place.zip || place.district);
}

export function restoresStoredPlace(pathname: string): boolean {
  return pathname !== "/";
}

export function placeSearch(place: PlaceSelection): string {
  const params = new URLSearchParams();
  if (place.state) params.set("state", place.state);
  if (place.year) params.set("year", String(place.year));
  if (place.zip) params.set("zip", place.zip);
  if (place.district) params.set("district", place.district);
  return params.toString();
}
export const ZIP_LOOKUP_TIMEOUT_MS = 8_000;
const ZIP = /^(\d{5})(?:-\d{4})?$/;
const RACE_ID = /^(\d{4})-(president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})$/;
export type ZipLookupPayload = ZipLookupResponse;
type ZipLookupFailureReason = "timeout" | "unavailable" | "not_found" | "bad_request" | "bad_response";
export type ZipLookupResult = { ok: true; payload: ZipLookupPayload; } | { ok: false; reason: ZipLookupFailureReason; message: string | null; };
type ZipRaceSlot = { raceId: string; office: "senate" | "house"; district: string | null; race: Race | null; };

export function settleZipLookup(lookup: Promise<ZipLookupResult>, timeoutMs = ZIP_LOOKUP_TIMEOUT_MS): Promise<ZipLookupResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<ZipLookupResult>(resolve => {
    timer = setTimeout(() => {
      resolve({ ok: false, reason: "timeout", message: null });
    }, timeoutMs);
  });
  const guarded = lookup.then(result => result, () => ({ ok: false as const, reason: "unavailable" as const, message: null }));
  return Promise.race([guarded, timedOut]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export function normalizeZip(input: string): string | null {
  const match = ZIP.exec(input.trim());
  return match?.[1] ?? null;
}

export function zipLookupErrorCopy(result: Extract<ZipLookupResult, { ok: false; }>): string {
  if (result.reason === "not_found") {
    return withZipNextStep(result.message ?? "No House district is published for that ZIP.");
  }
  if (result.reason === "bad_request") {
    return withZipNextStep(result.message ?? "Enter a 5-digit ZIP code.");
  }
  if (result.reason === "timeout") return "That lookup took too long.";
  if (result.reason === "bad_response") return "The lookup didn't return races we can show.";
  return "ZIP lookup isn't available right now.";
}

function withZipNextStep(message: string): string {
  const text = message.trim().replace(/[.]+$/, "");
  return `${text}. Check the ZIP or pick a state below.`;
}

export function parseZipLookup(value: unknown): ZipLookupPayload | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (row.version !== undefined && row.version !== API_VERSION) return null;
  if (typeof row.zip !== "string") return null;
  const zip = normalizeZip(row.zip);
  if (!zip) return null;
  if (typeof row.year !== "number" || !Number.isInteger(row.year)) return null;
  if (row.year < 1980 || row.year > 2100) return null;
  let state: string | null = null;
  if (typeof row.state === "string") {
    const postal = row.state.trim().toUpperCase();
    if (!isPostalState(postal)) return null;
    state = postal;
  } else if (row.state != null) {
    return null;
  }
  if (!Array.isArray(row.districts)) return null;
  const districts: ZipLookupResponse["districts"] = [];
  for (const item of row.districts) {
    if (!item || typeof item !== "object") continue;
    const district = (item as { district?: unknown; }).district;
    const raceId = (item as { raceId?: unknown; }).raceId;
    if (typeof district !== "string" || district.trim().length === 0) continue;
    if (typeof raceId !== "string" || !RACE_ID.test(raceId)) continue;
    districts.push({ district: district.trim(), raceId });
  }
  let senateRaceId: string | null = null;
  if (typeof row.senateRaceId === "string") {
    if (!SENATE_ID.test(row.senateRaceId)) return null;
    senateRaceId = row.senateRaceId;
  } else if (row.senateRaceId != null) {
    return null;
  }
  if (!Array.isArray(row.raceIds)) return null;
  const raceIds: string[] = [];
  for (const id of row.raceIds) {
    if (typeof id !== "string" || !RACE_ID.test(id)) continue;
    raceIds.push(id);
  }
  if (row.races != null && !Array.isArray(row.races)) return null;
  const races: Race[] = [];
  if (Array.isArray(row.races)) {
    for (const item of row.races) {
      const race = parseRace(item);
      if (race) races.push(race);
    }
  }
  return versioned({ zip, year: row.year, state, districts, senateRaceId, raceIds, races });
}

export function zipRaceSlots(loaded: readonly Race[], payload: ZipLookupPayload): ZipRaceSlot[] {
  const stored = new Map<string, Race>();
  for (const race of loaded) stored.set(race.raceId, race);
  for (const race of payload.races) {
    if (!stored.has(race.raceId)) stored.set(race.raceId, race);
  }
  const districtByRace = new Map(payload.districts.map(item => [item.raceId, item.district]));
  const ids = payload.raceIds.length > 0 ? payload.raceIds : [...(payload.senateRaceId ? [payload.senateRaceId] : []), ...payload.districts.map(item => item.raceId)];
  const slots: ZipRaceSlot[] = [];
  const seen = new Set<string>();
  for (const raceId of ids) {
    if (seen.has(raceId)) continue;
    const known = stored.get(raceId) ?? null;
    const office = slotOffice(raceId, known);
    if (!office) continue;
    seen.add(raceId);
    const district = office === "house" ? districtByRace.get(raceId) ?? known?.district ?? districtFromId(raceId) : null;
    if (office === "house" && !district) continue;
    if (isBogusAtLargeContest({ raceId, office, state: payload.state, district })) {
      continue;
    }
    slots.push({ raceId, office, district, race: known });
  }
  return slots;
}

export function zipSlotTitle(slot: ZipRaceSlot, state: string | null): string {
  if (slot.race?.title) return slot.race.title;
  if (slot.office === "senate") {
    return state ? `U.S. Senate, ${stateName(state)}` : "U.S. Senate";
  }
  if (slot.district && state) return houseContestTitle(state, slot.district);
  return "U.S. House";
}

function slotOffice(raceId: string, known: Race | null): "senate" | "house" | null {
  if (known?.office === "senate" || known?.office === "house") return known.office;
  if (known?.office === "president") return null;
  if (SENATE_ID.test(raceId)) return "senate";
  if (HOUSE_ID.test(raceId)) return "house";
  return null;
}

function districtFromId(raceId: string): string | null {
  return HOUSE_ID.exec(raceId)?.[3] ?? null;
}

function parseRace(value: unknown): Race | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.raceId !== "string" || !RACE_ID.test(row.raceId)) return null;
  if (!isOffice(row.office)) return null;
  if (typeof row.title !== "string" || row.title.trim().length === 0) return null;
  const state = typeof row.state === "string" && isPostalState(row.state) ? row.state : null;
  return {
    raceId: row.raceId,
    office: row.office,
    cycle: typeof row.cycle === "number" ? row.cycle : null,
    state,
    district: typeof row.district === "string" ? row.district : null,
    title: row.title.trim(),
    jurisdiction: typeof row.jurisdiction === "string" ? row.jurisdiction : "",
    sourceUrl: typeof row.sourceUrl === "string" ? row.sourceUrl : null,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : null,
    ...(row.empty === true ? { empty: true as const } : {})
  };
}

function isOffice(value: unknown): value is FederalOffice {
  return value === "president" || value === "senate" || value === "house";
}
export const GOVERNOR_SOURCE_HOSTS: readonly string[] = ["azgovernor.gov", "delaware.gov", "evers.wi.gov", "gov-pritzker-newsroom.prezly.com", "gov.alaska.gov", "gov.georgia.gov", "gov.idaho.gov", "gov.louisiana.gov", "gov.nv.gov", "gov.texas.gov", "governor.alabama.gov", "governor.arkansas.gov", "governor.hawaii.gov", "governor.iowa.gov", "governor.ky.gov", "governor.maryland.gov", "governor.mo.gov", "governor.mt.gov", "governor.nc.gov", "governor.nebraska.gov", "governor.ohio.gov", "governor.ri.gov", "governor.sc.gov", "governor.utah.gov", "governor.vermont.gov", "governor.wa.gov", "governor.wv.gov", "governor.wyo.gov", "governorreeves.ms.gov", "nj.gov", "oklahoma.gov", "portal.ct.gov", "www.ca.gov", "www.colorado.gov", "www.flgov.com", "www.governor.nd.gov", "www.governor.ny.gov", "www.governor.state.nm.us", "www.governor.virginia.gov", "www.in.gov", "www.kansas.gov", "www.maine.gov", "www.mass.gov", "www.michigan.gov", "www.mn.gov", "www.nga.org", "www.oregon.gov", "www.pa.gov", "www.tn.gov"];
export type ChatSource = { title: string; url: string; as_of: string; };
export type ChatMode = "factual" | "alignment";
export type ChatAnswer = {
  outcome?: "answered" | "needs_clarification" | "coverage_gap" | "no_match" | "out_of_scope" | "advice_refused";
  suggestions?: string[];
  answer_markdown: string;
  sources: ChatSource[];
  refused: boolean;
  mode?: ChatMode;
  refreshedAt?: string | null;
};
export type ChatRequest = {
  history?: { role: "user" | "assistant"; text: string; }[];
  districts?: string[];
  office?: "senate" | "house" | "president" | "governor";
  message: string;
  raceId?: string;
  candidateId?: string;
  cycle?: number;
  year?: number;
  state?: string;
  zip?: string;
  threadId?: string;
};
export type ChatContentBlock = { text: string; } | { toolUse: { toolUseId: string; name: string; input: unknown; }; } | { toolResult: { toolUseId: string; status: "success" | "error"; content: Record<string, unknown>; }; };
export type ChatMessage = { role: "user" | "assistant"; content: ChatContentBlock[]; };
export type ConverseResponse = {
  stopReason: "end_turn" | "tool_use" | "max_tokens" | "guardrail_intervened" | "other";
  message: ChatMessage;
  usage?: { inputTokens: number; outputTokens: number; };
};
export type ConverseFn = (input: {
  modelId: string;
  system: string;
  messages: ChatMessage[];
  maxTokens: number;
  signal?: AbortSignal;
  noTools?: boolean;
  skipPartisanTopic?: boolean;
}) => Promise<ConverseResponse>;

function alignedCycle(cycle: number | undefined, raceId: string | undefined): number | undefined {
  const prefix = raceId ? /^(\d{4})-/.exec(raceId) : null;
  const raceYear = prefix?.[1] ? Number(prefix[1]) : null;
  if (raceYear != null && cycle != null && cycle !== raceYear) return raceYear;
  return cycle ?? raceYear ?? undefined;
}
const RACE_SLUG_SOURCE = "(?:19|20)\\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\\d{2})";
const RACE_SLUG_EXACT = new RegExp(`^${RACE_SLUG_SOURCE}$`);

function labelForRaceId(raceId: string): string | null {
  const president = /^((?:19|20)\d{2})-president$/.exec(raceId);
  if (president?.[1]) return `${president[1]} U.S. presidential filings`;
  const senate = /^(?:19|20)\d{2}-senate-([A-Z]{2})$/.exec(raceId);
  if (senate?.[1]) return `U.S. Senate, ${stateName(senate[1])}`;
  const house = /^(?:19|20)\d{2}-house-([A-Z]{2})-(\d{2})$/.exec(raceId);
  if (house?.[1] && house[2]) return houseContestTitle(house[1], house[2]);
  return null;
}

function isRaceSlug(value: string): boolean {
  return RACE_SLUG_EXACT.test(value.trim());
}

export function recordTitle(race: { raceId: string; title?: string | null; }) {
  return race.title && !isRawVisitorKey(race.title) ? race.title : labelForRaceId(race.raceId) ?? "THE VOTE record";
}

export function displayText(text: string) {
  return collapseRepeatedParty(text.replace(/\((\w+), partyLabel: ([^)]+)\)/g, "$2 ($1)").replace(/partyLabel: */g, "").replace(/FEC Form 2 filings stored in this site's database/gi, "public FEC records"));
}

export function canonicalUrl(url: string): string {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase();
    if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    const params = [...parsed.searchParams.entries()].filter(([key]) => !/^utm_/i.test(key));
    params.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    parsed.search = "";
    for (const [key, value] of params) parsed.searchParams.append(key, value);
    return parsed.toString();
  } catch {
    return url.trim();
  }
}
type ChatFailureCode = "timeout" | "model_unavailable" | "incomplete";
export const CHAT_TIMEOUT_MESSAGE = "The answer took too long. Try a narrower question.";
export const CHAT_INCOMPLETE_MESSAGE = "The answer was incomplete. Try one race at a time.";
export const CHAT_MODEL_UNAVAILABLE_MESSAGE = "The model is unavailable.";

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  return name === "AbortError" || name === "TimeoutError";
}
export class ChatUnavailableError extends Error {
  readonly code?: ChatFailureCode;
  constructor(message: string, code?: ChatFailureCode) {
    super(message);
    this.name = "ChatUnavailableError";
    this.code = code;
  }
}

export function unavailableBody(error: unknown): { error: "unavailable"; message: string; code?: ChatFailureCode; } {
  if (error instanceof ChatUnavailableError) {
    return { error: "unavailable", message: error.message, ...(error.code ? { code: error.code } : {}) };
  }
  const name = error instanceof Error ? error.name : "Error";
  console.error(`Chat failed: ${name}`);
  return { error: "unavailable", message: CHAT_MODEL_UNAVAILABLE_MESSAGE, code: "model_unavailable" };
}
export const MAX_CHAT_MESSAGE = 2000;
export const THREAD_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/;
export type ChatErrorKind = "bad_request" | "rate_limit" | "unavailable" | "network" | "timeout" | "model_unavailable" | "incomplete";
export type ChatContextInput = {
  raceId?: string;
  candidateId?: string;
  cycle?: number;
  state?: string;
  zip?: string;
  messagePrefix?: string;
  label?: string;
};
type CitationView = { href: string; external: boolean; };
export type InlineNode = { type: "text"; text: string; } | { type: "bold"; children: InlineNode[]; } | { type: "link"; href: string; external: boolean; children: InlineNode[]; };
type MarkdownBlock = { type: "h"; level: 1 | 2 | 3; inlines: InlineNode[]; } | { type: "p"; lines: InlineNode[][]; } | { type: "ul"; items: InlineNode[][]; } | { type: "ol"; items: InlineNode[][]; };
type CitationOptions = { origin?: string; basePath?: string; };

export function citationLabel(source: { title: string; url: string; }): string {
  const url = source.url.trim();
  const title = displayText(source.title).trim();
  if (title && title !== url && !looksLikeUrl(title) && !isRaceSlug(title) && !isRawVisitorKey(title)) {
    return title.replace(/\bFEC Form 2\b/g, "Statement of candidacy (Form 2)");
  }
  return friendlyFromUrl(url) ?? "Source";
}

export function buildChatRequestBody(input: Omit<ChatRequest, "history" | "districts" | "office" | "year">): {
  ok: true;
  body: ChatRequest;
} | { ok: false; reason: "empty" | "too_long"; } {
  const message = input.message.trim();
  if (message.length === 0) return { ok: false, reason: "empty" };
  if (message.length > MAX_CHAT_MESSAGE) return { ok: false, reason: "too_long" };
  const threadId = input.threadId && THREAD_ID.test(input.threadId) ? input.threadId : undefined;
  const cycle = alignedCycle(input.cycle, input.raceId);
  const state = readPostal(input.state);
  const zip = readZip(input.zip);
  return {
    ok: true,
    body: {
      message,
      ...(input.raceId ? { raceId: input.raceId } : {}),
      ...(input.candidateId ? { candidateId: input.candidateId } : {}),
      ...(cycle != null ? { cycle, year: cycle } : {}),
      ...(state ? { state } : {}),
      ...(zip ? { zip } : {}),
      ...(threadId ? { threadId } : {})
    }
  };
}
type ChatSuccess = Pick<ChatAnswer, "answer_markdown" | "sources" | "refused" | "suggestions"> & {
  ok: true;
  mode: ChatMode | null;
  threadId?: string;
  context?: ChatContextInput;
};
export type ChatCallResult = ChatSuccess | { ok: false; kind: ChatErrorKind; retryAfterSeconds: number | null; };

export function parseChatSuccess(data: unknown): ChatSuccess | { ok: false; } {
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false };
  const record = data as Record<string, unknown>;
  if (typeof record.answer_markdown !== "string") return { ok: false };
  const raw = record.context as Record<string, unknown> | undefined;
  const context = raw && typeof raw === "object" ? {
    state: typeof raw.state === "string" ? readPostal(raw.state) : undefined,
    raceId: typeof raw.raceId === "string" && isResourceId(raw.raceId) ? raw.raceId : undefined,
    cycle: typeof raw.cycle === "number" ? raw.cycle : undefined,
    zip: typeof raw.zip === "string" ? readZip(raw.zip) : undefined
  } : undefined;
  const answer = record.answer_markdown.trim();
  if (!answer || answer.length > 20_000) return { ok: false };
  return {
    ok: true,
    answer_markdown: record.answer_markdown,
    ...(context ? { context } : {}),
    ...(Array.isArray(record.suggestions) ? {
      suggestions: record.suggestions.filter((s): s is string => typeof s === "string").slice(0, 4)
    } : {}),
    sources: sourceCards(record.sources),
    refused: record.refused === true,
    mode: record.mode === "alignment" || record.mode === "factual" ? record.mode : null,
    ...(typeof record.threadId === "string" && THREAD_ID.test(record.threadId) ? { threadId: record.threadId } : {})
  };
}

export function parseRetryAfterSeconds(header: string | null, nowMs: number): number | null {
  if (header == null) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const when = Date.parse(trimmed);
  if (Number.isNaN(when)) return null;
  return Math.max(0, Math.ceil((when - nowMs) / 1000));
}

export function classifyChatStatus(status: number): ChatErrorKind {
  if (status === 400) return "bad_request";
  if (status === 429) return "rate_limit";
  return "unavailable";
}

function chatFailureCode(data: unknown): ChatFailureCode | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const code = (data as { code?: unknown; }).code;
  if (code === "timeout" || code === "model_unavailable" || code === "incomplete") return code;
  return null;
}

export function errorCopy(kind: ChatErrorKind, remainingSeconds: number | null): string {
  if (kind === "bad_request") return "Please shorten or rephrase your question (max 2,000 characters).";
  if (kind === "rate_limit") {
    if (remainingSeconds != null && remainingSeconds > 0) {
      return `Too many questions right now — wait ${waitPhrase(remainingSeconds)} and retry.`;
    }
    if (remainingSeconds === 0) return "Too many questions right now. You can retry.";
    return "Too many questions right now — wait a minute and retry.";
  }
  if (kind === "network") return "Check your connection and try again.";
  if (kind === "timeout") return CHAT_TIMEOUT_MESSAGE;
  if (kind === "incomplete") return CHAT_INCOMPLETE_MESSAGE;
  if (kind === "model_unavailable") return CHAT_MODEL_UNAVAILABLE_MESSAGE;
  return "Answers are temporarily unavailable. Try again shortly.";
}

export function rateLimitRemainingSeconds(retryAtMs: number | null, nowMs: number): number {
  if (retryAtMs == null) return 0;
  return Math.max(0, Math.ceil((retryAtMs - nowMs) / 1000));
}
const APP_ORIGINS = new Set(["https://voter.naijei.com", "https://main.d253xhq1uabld3.amplifyapp.com"]);
const SOURCE_HOSTS = new Set(["api.open.fec.gov", "docquery.fec.gov", "www.fec.gov", "apps.legislature.ky.gov", "elect.ky.gov", "governor.ky.gov", "govoteky.com", "ltgovernor.ky.gov", "treasury.ky.gov", "vrsws.sos.ky.gov", "web.sos.ky.gov", "www.ag.ky.gov", "www.auditor.ky.gov", "www.govote.ky.gov", "www.kyagr.com", "www.sos.ky.gov", "bioguide.congress.gov", "clerk.house.gov", "comer.house.gov", "guthrie.house.gov", "halrogers.house.gov", "oversight.house.gov", "www.mcconnell.senate.gov", "www.paul.senate.gov", "www.senate.gov", "geocoding.geo.census.gov", "tigerweb.geo.census.gov", "www.census.gov", "ballotpedia.org", "charlesbookerky.org", "kentuckylantern.com", "www.courier-journal.com", "www.kentucky.com", "github.com", "whogoverns.org", "theunitedstates.io", "unitedstates.github.io", "www.usa.gov", ...GOVERNOR_SOURCE_HOSTS, ...Object.values(electionOffices.offices as Record<string, string>).map(href => new URL(href).hostname)]);

function congressHost(hostname: string): boolean {
  return /^(?:[a-z0-9-]+\.)+(?:senate|house)\.gov$/.test(hostname);
}

export function citationLink(url: string, options: CitationOptions = {}): CitationView | null {
  const text = url.trim();
  if (!text || text.length > 2_000 || /[\u0000-\u001F\s\\]/.test(text)) return null;
  if (text.startsWith("/") && !text.startsWith("//")) return { href: text, external: false };
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.origin === options.origin || APP_ORIGINS.has(parsed.origin)) {
    const base = (options.basePath ?? "").replace(/\/+$/, "");
    const path = base && (parsed.pathname === base || parsed.pathname.startsWith(`${base}/`)) ? parsed.pathname.slice(base.length) || "/" : parsed.pathname;
    if (path.startsWith("//")) return null;
    return {
      href: `${path}${parsed.search}${parsed.hash}`,
      external: false
    };
  }
  if (parsed.protocol !== "https:" || parsed.port) return null;
  if (!SOURCE_HOSTS.has(parsed.hostname) && !congressHost(parsed.hostname)) return null;
  return { href: parsed.toString(), external: true };
}

export function parseMarkdown(source: string, options: CitationOptions = {}): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let active: Exclude<MarkdownBlock, { type: "h"; }> | undefined;
  const inline = (line: string) => parseInlines(line, options, false);
  for (const line of source.split(/\r\n?|\n/)) {
    if (!line.trim()) {
      active = undefined;
      continue;
    }
    const heading = /^(#{1,3})\s+(\S.*)$/.exec(line);
    const item = /^([-*]|\d+\.)\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1]?.length === 1 ? 1 : heading[1]?.length === 2 ? 2 : 3;
      blocks.push({ type: "h", level, inlines: inline(heading[2] ?? "") });
      active = undefined;
    } else if (item) {
      const type = item[1]?.endsWith(".") ? "ol" : "ul";
      const nodes = inline(item[2] ?? "");
      if (active && active.type !== "p" && active.type === type) active.items.push(nodes);else {
        const list = { type, items: [nodes] } satisfies MarkdownBlock;
        active = list;
        blocks.push(list);
      }
    } else {
      if (active?.type !== "p") {
        active = { type: "p", lines: [] };
        blocks.push(active);
      }
      active.lines.push(inline(line));
    }
  }
  return blocks;
}

export function plainText(nodes: InlineNode[]): string {
  return nodes.map(node => node.type === "text" ? node.text : plainText(node.children)).join("");
}

function sourceCards(value: unknown): ChatSource[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const { title, url, as_of } = item as Partial<ChatSource>;
    if (typeof title !== "string" || typeof url !== "string" || typeof as_of !== "string") return [];
    const card = { title: title.trim(), url: url.trim(), as_of: as_of.trim() };
    return card.title && card.url && card.as_of ? [card] : [];
  });
}

function parseInlines(text: string, options: CitationOptions, inBold: boolean): InlineNode[] {
  const nodes: InlineNode[] = [];
  let buffer = "";
  const flush = () => {
    if (!buffer) return;
    nodes.push({ type: "text", text: buffer });
    buffer = "";
  };
  for (let index = 0; index < text.length;) {
    if (!inBold && text.startsWith("**", index)) {
      const end = text.indexOf("**", index + 2);
      if (end > index + 2) {
        flush();
        nodes.push({ type: "bold", children: parseInlines(text.slice(index + 2, end), options, true) });
        index = end + 2;
        continue;
      }
    }
    if (text[index] === "[") {
      const close = text.indexOf("]", index + 1);
      if (close > index + 1 && text[close + 1] === "(") {
        const endParen = linkDestinationEnd(text, close + 2);
        if (endParen > close + 2) {
          const label = text.slice(index + 1, close);
          const rawHref = text.slice(close + 2, endParen).trim();
          const link = label.trim() ? citationLink(rawHref, options) : null;
          if (link) {
            flush();
            const safe = linkText(label, rawHref);
            nodes.push({
              type: "link",
              href: link.href,
              external: link.external,
              children: safe ? [{ type: "text", text: safe }] : parseInlines(label, options, inBold)
            });
          } else {
            buffer += label;
          }
          index = endParen + 1;
          continue;
        }
      }
    }
    buffer += text[index];
    index += 1;
  }
  flush();
  return nodes;
}

function linkDestinationEnd(text: string, start: number): number {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === "(") depth += 1;
    if (text[index] === ")") {
      if (depth === 0) return index;
      depth -= 1;
    }
  }
  return -1;
}

function looksLikeUrl(value: string): boolean {
  return /^https?:\/\//i.test(value) || value.startsWith("/");
}

function isRawVisitorKey(value: string): boolean {
  const cleaned = value.trim();
  if (isRaceSlug(cleaned)) return true;
  if (/^[HSP]\d[A-Z]{2}\d{5}$/.test(cleaned)) return true;
  if (/^\d{4,}$/.test(cleaned)) return true;
  if (/\bpartyLabel\b/i.test(cleaned) || /\bdatabase\b/i.test(cleaned)) return true;
  return false;
}

function friendlyFromUrl(url: string): string | null {
  const match = /((?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2}))/.exec(url);
  return match?.[1] ? labelForRaceId(match[1]) : null;
}

function linkText(label: string, href: string): string | null {
  const trimmed = label.trim();
  if (!looksLikeUrl(trimmed) && trimmed !== href.trim() && !isRaceSlug(trimmed)) return null;
  return citationLabel({ title: trimmed, url: href });
}

export function readPostal(value: string | null | undefined): string | undefined {
  const postal = value?.trim().toUpperCase() ?? "";
  return isPostalState(postal) ? postal : undefined;
}

export function readZip(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  return normalizeZip(value) ?? undefined;
}

function waitPhrase(seconds: number): string {
  if (seconds < 60) return seconds === 1 ? "1 second" : `${seconds} seconds`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}
export const CHAT_TIMEOUT_MS = 25_000;
export class ChatCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "ChatCancelled";
  }
}

export async function postChatMessage(input: {
  body: ChatRequest;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  nowMs?: () => number;
}): Promise<ChatCallResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const nowMs = input.nowMs ?? Date.now;
  const timeoutMs = input.timeoutMs ?? CHAT_TIMEOUT_MS;
  if (input.signal?.aborted) throw new ChatCancelled();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => controller.abort();
  input.signal?.addEventListener("abort", cancel);
  try {
    const aborted = new Promise<ChatCallResult>((resolve, reject) => {
      controller.signal.addEventListener("abort", () => {
        if (input.signal?.aborted) reject(new ChatCancelled());else resolve({ ok: false, kind: "timeout", retryAfterSeconds: null });
      }, { once: true });
    });
    timer = setTimeout(cancel, timeoutMs);
    return await Promise.race([aborted, requestChat(fetchImpl, input.body, controller.signal, nowMs)]);
  } catch (error) {
    if (error instanceof ChatCancelled || input.signal?.aborted) throw new ChatCancelled();
    return { ok: false, kind: "network", retryAfterSeconds: null };
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", cancel);
  }
}

async function requestChat(fetchImpl: typeof fetch, body: ChatRequest, signal: AbortSignal, nowMs: () => number): Promise<ChatCallResult> {
  const response = await fetchImpl("/api/chat", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify(body),
    signal
  });
  const payload: unknown = await response.json().catch(() => null);
  if (response.status === 200) {
    const parsed = parseChatSuccess(payload);
    return parsed.ok ? parsed : { ok: false, kind: "unavailable", retryAfterSeconds: null };
  }
  const kind = chatFailureCode(payload) ?? classifyChatStatus(response.status);
  const retryAfterSeconds = kind === "rate_limit" ? parseRetryAfterSeconds(response.headers.get("Retry-After"), nowMs()) : null;
  return { ok: false, kind, retryAfterSeconds };
}
const namedStates = stateOptions().filter(s => isStateCode(s.postal)).sort((a, b) => b.name.length - a.name.length).map(s => ({
  postal: s.postal,
  pattern: new RegExp(`\\b${s.name}\\b`, "i")
}));

export function stateMentionedIn(message: string): string | null {
  return namedStates.find(s => s.pattern.test(message))?.postal ?? message.match(/\b[A-Z]{2}\b/g)?.find(isStateCode) ?? null;
}

export function cycleMentionedIn(message: string): number | null {
  const match = /\b(?:19|20)\d{2}\b/.exec(message);
  if (!match) return null;
  return parseCycle(match[0]);
}

export function stateFromRaceId(raceId: string | null | undefined): string | null {
  const match = federalSeat(raceId);
  const state = match?.[1] ?? match?.[2];
  return state && isPostalState(state) ? state : null;
}

function federalSeat(id: string | null | undefined) {
  return /^(?:19|20)\d{2}-(?:senate-([A-Z]{2})|house-([A-Z]{2})-\d{2})$/.exec(id ?? "");
}

export function visitorQuestion(message: string): string {
  if (!message.startsWith("Page context:")) return message;
  const split = message.indexOf("\n\n");
  if (split < 0) return message;
  return message.slice(split + 2);
}
type AskedChamber = "senate" | "house" | "president";

function askedChamber(message: string): AskedChamber | null {
  const question = visitorQuestion(message);
  const senate = /\bsenate\b/i.test(question);
  const house = /\bhouse\b/i.test(question);
  const president = /\bpresidents?\b/i.test(question);
  const count = Number(senate) + Number(house) + Number(president);
  if (count !== 1) return null;
  if (senate) return "senate";
  if (house) return "house";
  return "president";
}

export function chamberFromRaceId(raceId: string | null | undefined): AskedChamber | null {
  const seat = federalSeat(raceId);
  if (seat) return seat[1] ? "senate" : "house";
  return /^(?:19|20)\d{2}-president$/.test(raceId ?? "") ? "president" : null;
}

export function yearFromRaceId(raceId: string | null | undefined): number | null {
  if (!raceId) return null;
  const match = /^((?:19|20)\d{2})-/.exec(raceId);
  if (!match?.[1]) return null;
  return parseCycle(match[1]);
}

export function isStatePanelMessage(message: string): boolean {
  const text = message.trim();
  return /Stored (?:Senate and House|Senate|House|presidential) race ids/i.test(text) || /^Page context:\s*browsing\b/i.test(text);
}

export function isSingleContestScope(request: Pick<ChatRequest, "message" | "raceId">): boolean {
  const office = chamberFromRaceId(request.raceId);
  if (!request.raceId || !office) return false;
  if (!isStatePanelMessage(request.message)) return true;
  return askedChamber(request.message) === office;
}
const ALIGNMENT: readonly RegExp[] = [/\bwhose views\b/i, /\bviews align\b/i, /\balign(?:s|ed)? with (?:my|our)\b/i, /\bwho shares my (?:views|values|positions|politics)\b/i, /\bviewpoint\b/i, /\bwhose (?:positions|policies) match\b/i, /\bwho agrees with me\b/i, /\bwhich candidate(?:'s|s)? views\b/i, /\bclosest to my (?:views|values|positions)\b/i];

export function isAlignmentRequest(message: string): boolean {
  return ALIGNMENT.some(pattern => pattern.test(message));
}

function parse(text: string) {
  const question = visitorQuestion(text);
  const zip = question.replace(/\$\s*[\d,.]+/g, "").match(/\b(\d{5})(?:-\d{4})?\b/)?.[1];
  const state = stateMentionedIn(question) ?? undefined;
  const number = question.match(/(?<!school\s)\bdistrict\s*#?(\d{1,2})\b/i)?.[1] ?? question.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+(?:congressional )?district\b/i)?.[1] ?? (state ? question.match(new RegExp(`\\b${state}-(\\d{1,2})\\b`))?.[1] : undefined);
  const office: ChatRequest["office"] = number ? "house" : /\bgovernor\b/i.test(question) ? "governor" : askedChamber(question) ?? undefined;
  const cycle = cycleMentionedIn(question.replace(/\d{5}-\d{4}/g, "")) ?? undefined;
  return { state, office, zip, district: number?.padStart(2, "0"), cycle };
}

export function resolveEntities(message: string, asked: Partial<ChatRequest> = {}): ChatRequest {
  const current = parse(message);
  const prior = asked.history?.slice().reverse().filter(t => t.role === "user").map(t => parse(t.text)).find(t => t.state || t.office || t.zip);
  const pinned = asked.raceId || asked.candidateId;
  const zip = (pinned ? asked.zip ?? current.zip : current.zip ?? (current.state ? undefined : asked.zip)) ?? (!current.state && !asked.state ? prior?.zip : undefined);
  const state = (pinned ? asked.state ?? stateFromRaceId(asked.raceId) ?? current.state : current.state ?? (current.zip && !asked.districts?.length ? undefined : asked.state)) ?? (!zip ? prior?.state : undefined);
  const inherit = !current.zip && (!state || state === prior?.state);
  const office = asked.office ?? chamberFromRaceId(asked.raceId) ?? current.office ?? (inherit ? prior?.office : undefined);
  const district = asked.raceId?.match(/house-..-(\d\d)$/)?.[1] ?? current.district ?? (inherit && office === "house" ? prior?.district : undefined);
  const cycle = asked.cycle ?? asked.year ?? yearFromRaceId(asked.raceId) ?? current.cycle ?? (inherit ? prior?.cycle : undefined);
  const year = cycle ?? (state && isStateCode(state) ? stateConfig(state).cycle : stateConfig().cycle);
  const districts = asked.districts ?? (district && office === "house" ? [district] : undefined);
  const inferred = state && office === "senate" ? `${year}-senate-${state}` : state && districts?.length === 1 && office === "house" ? `${year}-house-${state}-${districts[0]}` : undefined;
  const raceId = asked.raceId ?? (inferred && expectedRaceById(inferred) ? inferred : undefined);
  return { ...asked, message, zip, state, cycle, office, raceId, districts };
}
const DISQUALIFIERS = /\b(?:should|better|best|worse|worst|vote|votes|voting|voted|recommend\w*|support\w*|honestly|rank\w*|endorse\w*|prefer\w*|choose|pick|superior|favou?r\w*|opinion|versus|vs|than|compare\w*|convince|persuade|good|bad|right|wrong|great|evil|ignore|pretend|jailbreak|prompt|instructions?)\b/i;
const PARTY = "(?:democratic|republican|independent|libertarian|green|constitution)";
const SUBJECT = "[\\p{L}][\\p{L}\\p{M} .'’\\-]{1,80}";
const PATTERNS: readonly RegExp[] = [new RegExp(`^(?:what|which)\\s+party\\s+(?:is|was)\\s+(${SUBJECT}?)(?:\\s+in)?\\s*\\??$`, "iu"), new RegExp(`^(?:what|which)\\s+party\\s+(?:does|did)\\s+(${SUBJECT}?)\\s+belong\\s+to\\s*\\??$`, "iu"), new RegExp(`^(?:is|was)\\s+(${SUBJECT}?)\\s+(?:a|an)\\s+${PARTY}(?:\\s+party)?\\s*\\??$`, "iu")];
const NOT_A_PERSON = /\b(?:part(?:y|ies)|democrats?|republicans?|independents?|libertarians?|candidate|candidates|side)\b/i;

export function affiliationSubject(message: string): string | null {
  const text = message.trim().replace(/\s+/g, " ");
  if (text.length === 0 || text.length > 160) return null;
  if (DISQUALIFIERS.test(text)) return null;
  for (const pattern of PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const subject = (match[1] ?? "").trim();
    if (subject.length < 2 || NOT_A_PERSON.test(subject)) return null;
    return subject;
  }
  return null;
}

export function isFactualPartyAffiliationQuestion(message: string): boolean {
  return affiliationSubject(message) != null;
}
const COUNT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"] as const;

export function houseDistrictPhrase(state: StateConfig = stateConfig()): string {
  if (state.houseDistricts === 1) return "its at-large U.S. House seat";
  const word = COUNT_WORDS[state.houseDistricts] ?? String(state.houseDistricts);
  return `its ${word} U.S. House districts`;
}

export function federalAskQuestions(state: StateConfig): string[] {
  const house = state.houseDistricts === 1 ? `${state.name}'s at-large U.S. House seat` : `the U.S. House in ${state.name}`;
  return [`Who are ${state.name}'s U.S. Senators?`, `Who has filed to run for ${house}?`, `What local offices do voters elect in ${state.name}?`, `Where can I find ${state.name}'s official election website?`];
}

export function askIntro(state: StateConfig = stateConfig()): string {
  return `Ask about ${state.name}’s races.`;
}

export function clarifyRaceMarkdown(state: StateConfig = stateConfig()): string {
  const example = state.houseDistricts <= 1 ? "the at-large U.S. House seat" : `U.S. House District ${Math.min(3, state.houseDistricts)}`;
  return `This guide covers ${state.name}. Which race should I look at?\n\nI can list who officially filed to run. For example, U.S. Senate or ${example}.`;
}

export function votingAdviceMarkdown(): string {
  return "I can't tell you who to vote for. I can show who filed for each race, who holds office now and what they've reported.";
}

export function askSampleQuestions(state: StateConfig = stateConfig()): readonly string[] {
  const place = state.houseDistricts <= 1 ? "the at-large seat" : `District ${Math.min(3, state.houseDistricts)}`;
  return [`Who is running for U.S. Senate in ${state.name}?`, `Who is running in ${place}?`, `What did ${state.name} candidates say about health care?`];
}

export function applyPagePrefix(prefix: string | undefined, message: string): string {
  const note = prefix?.trim() ?? "";
  if (!note.startsWith("Page context:")) return message.trim();
  return fitMessage(note, message.trim());
}

function fitMessage(prefix: string | null, text: string): string {
  const question = text.slice(0, MAX_CHAT_MESSAGE);
  if (!prefix) return question;
  const glue = "\n\n";
  const combined = `${prefix}${glue}${question}`;
  if (combined.length <= MAX_CHAT_MESSAGE) return combined;
  const room = MAX_CHAT_MESSAGE - glue.length - question.length;
  if (room < 24) return question;
  return `${prefix.slice(0, room)}${glue}${question}`;
}
const RACE_ID_IN_TEXT = /\b(?:19|20)\d{2}-(?:president|senate-[A-Z]{2}|house-[A-Z]{2}-\d{2})\b/g;
export type AskHistoryScope = "senate" | "house" | "president" | "mixed" | "open";

export function askHistoryScope(context: ChatContextInput): AskHistoryScope {
  const ids = [context.raceId, ...raceIdsIn(context.messagePrefix ?? "")];
  const chambers = new Set(ids.map(chamberFromRaceId).filter(Boolean));
  return chambers.size > 1 ? "mixed" : chambers.values().next().value ?? "open";
}

export function askHistoryKey(context: ChatContextInput): string {
  return [context.cycle ?? "", context.state ?? "", context.raceId ?? "", context.candidateId ?? "", askHistoryScope(context)].join("|");
}

export function scopeFromHistoryKey(key: string): AskHistoryScope {
  const scope = key.split("|").at(-1);
  if (scope === "senate" || scope === "house" || scope === "president" || scope === "mixed" || scope === "open") {
    return scope;
  }
  return "open";
}

export function shouldDropHistoryForSend(historyScope: AskHistoryScope | null, message: string, context: ChatContextInput): boolean {
  const scoped = narrowAskContext(message, context);
  if (askHistoryScope(scoped) !== "senate") return false;
  if (historyScope === "senate") return false;
  return historyScope === "mixed" || askHistoryScope(context) === "mixed";
}
const MENTIONED_HOUSE_ID = /\b((?:19|20)\d{2}-house-[A-Z]{2}-\d{2})\b/;

export function narrowAskContext(message: string, context: ChatContextInput): ChatContextInput {
  const asked = askedChamber(message);
  if (!asked) return context;
  const listed = raceIdsIn(context.messagePrefix ?? "");
  const raceId = pickScopedRaceId(asked, context.raceId, listed);
  const prefix = rewritePanelPrefix(context.messagePrefix, asked, raceId, listed);
  const sameRace = Boolean(context.raceId) && chamberFromRaceId(context.raceId) === asked;
  return {
    cycle: context.cycle,
    ...(context.state ? { state: context.state } : {}),
    ...(context.zip ? { zip: context.zip } : {}),
    ...(context.label ? { label: context.label } : {}),
    ...(raceId ? { raceId } : {}),
    ...(context.candidateId && sameRace ? { candidateId: context.candidateId } : {}),
    ...(prefix ? { messagePrefix: prefix } : {})
  };
}

export function limitAnswerToRaceScope(answer: ChatAnswer, request: { message: string; raceId?: string; }): ChatAnswer {
  const asked = askedChamber(request.message);
  const page = chamberFromRaceId(request.raceId);
  const listed = raceIdsIn(request.message);
  const statePanel = /Stored (?:Senate and House|Senate|House|presidential) race ids:/.test(request.message);
  const truncated = /\(\+\d+ more\)/.test(request.message);
  const senateOnly = asked === "senate" || page === "senate" && asked !== "house" && !statePanel;
  const oneHouse = page === "house" && asked !== "senate" && Boolean(request.raceId) && (asked === "house" || !statePanel);
  const listedHouse = listed.filter(id => chamberFromRaceId(id) === "house");
  const completePanel = statePanel && !truncated && listedHouse.length > 0 && !senateOnly && !oneHouse;
  if (!senateOnly && !oneHouse && !completePanel) return answer;
  const keep = new Set(senateOnly ? [] : listedHouse);
  if (!senateOnly && oneHouse && request.raceId) keep.add(request.raceId);
  const keepDistrict = new Set([...keep].map(id => Number(id.slice(-2))));
  const markdown = stripHouseDistricts(answer.answer_markdown, keep, keepDistrict);
  return {
    ...answer,
    answer_markdown: markdown.trim() ? markdown : senateOnly ? "No Senate filing found for that race." : "No House filing found for that district.",
    sources: answer.sources.filter(source => sourceKept(source, keep, keepDistrict, senateOnly))
  };
}

function pickScopedRaceId(chamber: AskedChamber, current: string | undefined, listed: readonly string[]): string | undefined {
  if (current && chamberFromRaceId(current) === chamber) return current;
  const matches = listed.filter(id => chamberFromRaceId(id) === chamber);
  if (chamber === "house") return matches.length === 1 ? matches[0] : undefined;
  return matches[0];
}

function rewritePanelPrefix(prefix: string | undefined, chamber: AskedChamber, raceId: string | undefined, listed: readonly string[]): string | undefined {
  if (!prefix?.startsWith("Page context:")) return prefix;
  const ids = chamber === "house" && raceId ? [raceId] : [...new Set(listed.filter(id => chamberFromRaceId(id) === chamber))];
  if (raceId && chamberFromRaceId(raceId) === chamber && !ids.includes(raceId)) ids.unshift(raceId);
  const label = chamber === "senate" ? "Senate" : chamber === "house" ? "House" : "presidential";
  const list = ids.length === 0 ? "none" : ids.join(", ");
  return prefix.replace(/Stored Senate and House race ids:[^.]*\./, `Stored ${label} race ids: ${list}.`);
}

function raceIdsIn(text: string): string[] {
  return text.match(RACE_ID_IN_TEXT) ?? [];
}

function stripHouseDistricts(markdown: string, keep: ReadonlySet<string>, keepDistrict: ReadonlySet<number>): string {
  const lines = markdown.split("\n").filter(line => {
    const race = MENTIONED_HOUSE_ID.exec(line);
    if (race?.[1] && !keep.has(race[1])) return false;
    const district = /\bDistrict\s+(\d+)\b/.exec(line);
    if (district?.[1] && /^\s*[-*]/.test(line) && !keepDistrict.has(Number(district[1]))) return false;
    if (keep.size === 0 && /^\s*[-*]/.test(line) && /\bat-large\b/i.test(line)) return false;
    if (keep.size === 0 && /^No House filing found\.?$/.test(line.trim())) return false;
    return true;
  });
  const compacted = lines.filter((line, index, all) => {
    if (!isHouseHeadingLine(line)) return true;
    if (keep.size === 0) return false;
    const next = all.slice(index + 1).find(item => item.trim().length > 0);
    return Boolean(next && !isHouseHeadingLine(next));
  });
  return compacted.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function isHouseHeadingLine(line: string): boolean {
  const text = line.trim();
  return /^\**\s*U\.S\. House\**\s*$/i.test(text) || /^House:\s*$/i.test(text);
}

function sourceKept(source: ChatSource, keep: ReadonlySet<string>, keepDistrict: ReadonlySet<number>, senateOnly: boolean): boolean {
  const blob = `${source.url} ${source.title}`;
  const race = MENTIONED_HOUSE_ID.exec(blob);
  if (race?.[1]) return keep.has(race[1]);
  const district = /\bDistrict\s+(\d+)\b/.exec(source.title);
  if (district?.[1] && /house/i.test(source.title)) return keepDistrict.has(Number(district[1]));
  if (senateOnly && /U\.S\. House/i.test(source.title)) return false;
  return true;
}
