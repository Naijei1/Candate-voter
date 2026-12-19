import metadata from "../content/state-facts.json";
import electionOffices from "../../data/state-election-offices.json";
import { HOUSE_SEATS } from "./data/at-large";
import { stateName } from "./data/states";

export const STATE_CODES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA",
  "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD",
  "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
  "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
  "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
] as const;

export type StateCode = (typeof STATE_CODES)[number];

export type OfficialLink = { readonly href: string; readonly label: string };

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
  readonly results: {
    readonly live: OfficialLink;
    readonly official: OfficialLink;
    readonly sourceName: string;
  };
  readonly filings: { readonly name: string; readonly href: string };
  readonly quickCounties: readonly string[];
  readonly map: {
    readonly districts: string;
    readonly counties: string;
  };
};

export type FederalStateConfig = BaseStateConfig & {
  readonly guide: "federal";
  readonly pollsClose: null;
  readonly results: null;
  readonly filings: null;
  readonly quickCounties: readonly [];
  readonly map: {
    readonly districts: string;
    readonly counties: null;
  };
};

export type StateConfig = FullStateConfig | FederalStateConfig;

export type MapHints = {
  readonly fitPad: number;
  readonly localLatitude: boolean;
  readonly compactLabelDistricts: readonly string[];
  readonly hideHouseLegend: boolean;
};

const GENERIC_MAP_HINTS: MapHints = {
  fitPad: 20,
  localLatitude: false,
  compactLabelDistricts: [],
  hideHouseLegend: false,
};

const CYCLE = 2026;
const GENERAL_ELECTION = "2026-11-03";

const FACTS = metadata as Record<StateCode, { fips: string; zones: [string, ...string[]]; display?: string }>;

const OFFICES = electionOffices.offices as Record<StateCode, string>;

export const ELECTION_OFFICE_SOURCE = {
  name: electionOffices.source,
  href: electionOffices.sourceUrl,
  retrievedAt: electionOffices.retrievedAt,
} as const;

function federalState(code: StateCode): FederalStateConfig {
  const facts = FACTS[code];
  const name = stateName(code);
  const office = { href: OFFICES[code], label: `${name} official election website` };
  return {
    code,
    name,
    slug: code.toLowerCase(),
    fips: facts.fips,
    enabled: true,
    guide: "federal",
    houseDistricts: HOUSE_SEATS[code],
    timeZones: facts.zones,
    displayTimeZone: facts.display ?? facts.zones[0],
    pollsClose: null,
    generalElection: GENERAL_ELECTION,
    cycle: CYCLE,
    results: null,
    filings: null,
    quickCounties: [],
    electionOffice: office,
    voterInfo: office,
    map: { districts: `/geo/cd120/${code}.json`, counties: null },
    mapHints: GENERIC_MAP_HINTS,
  };
}

const KENTUCKY: FullStateConfig = {
  code: "KY",
  name: "Kentucky",
  slug: "ky",
  fips: "21",
  enabled: true,
  guide: "full",
  houseDistricts: 6,
  timeZones: ["America/New_York", "America/Chicago"],
  displayTimeZone: "America/New_York",
  pollsClose: "18:00",
  generalElection: GENERAL_ELECTION,
  cycle: CYCLE,
  results: {
    live: { href: "https://vrsws.sos.ky.gov/liveresults/", label: "Election night results" },
    official: { href: "https://elect.ky.gov/results/2020-2029/Pages/2026.aspx", label: "State Board of Elections results" },
    sourceName: "KY State Board of Elections",
  },
  filings: {
    name: "Kentucky Secretary of State",
    href: "https://web.sos.ky.gov/candidatefilings/Default.aspx?id=3",
  },
  quickCounties: ["Jefferson", "Fayette", "Kenton", "Boone", "Warren", "Hardin"],
  electionOffice: { href: OFFICES.KY, label: "Kentucky State Board of Elections" },
  voterInfo: { href: "https://vrsws.sos.ky.gov/VIC/Default.aspx", label: "Kentucky Voter Information Center" },
  map: {
    districts: "/geo/cd120/KY.json",
    counties: "/geo/counties/KY.json",
  },
  mapHints: {
    fitPad: 4,
    localLatitude: true,
    compactLabelDistricts: ["03"],
    hideHouseLegend: true,
  },
};

const STATES: Readonly<Record<StateCode, StateConfig>> = Object.fromEntries(
  STATE_CODES.map((code) => [code, code === "KY" ? KENTUCKY : federalState(code)]),
) as Record<StateCode, StateConfig>;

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
  const raw = (Array.isArray(value) ? value[0] : value)?.trim().toUpperCase() ?? "";
  return isStateCode(raw) ? raw : null;
}

export function enabledStates(): StateConfig[] {
  return STATE_CODES.map((code) => STATES[code]).filter((state) => state.enabled);
}

export function fullGuideStates(): FullStateConfig[] {
  return enabledStates().filter((state): state is FullStateConfig => state.guide === "full");
}

export function hasFullGuide(state: StateConfig): state is FullStateConfig {
  return state.guide === "full";
}

export function houseDistrictCodes(state: Pick<StateConfig, "houseDistricts">): string[] {
  if (state.houseDistricts === 1) return ["00"];
  return Array.from({ length: state.houseDistricts }, (_, index) => String(index + 1).padStart(2, "0"));
}

export function federalRaceIds(state: Pick<StateConfig, "code" | "cycle" | "houseDistricts">, cycle = state.cycle): string[] {
  return [
    `${cycle}-senate-${state.code}`,
    ...houseDistrictCodes(state).map((district) => `${cycle}-house-${state.code}-${district}`),
  ];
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
