import electionOffices from "../../data/state-election-offices.json";
import { HOUSE_SEATS } from "./data/at-large";
import { stateName } from "./data/states";

/**
 * The 50 states the site covers.
 *
 * Every state has federal records: current members of Congress, FEC Form 2
 * filings for its Senate and House races, its local office taxonomy and its
 * news directory. Kentucky also has the full ballot guide (`guide: "full"`):
 * the certified ballot, county maps, results links and profiles. Other states
 * use `guide: "federal"` until that data is verified.
 *
 * Everything that differs by state lives here: district count, time zones,
 * election dates, official election office and map files. Pages and helpers
 * read these values instead of repeating Kentucky constants.
 */

export const STATE_CODES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA",
  "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD",
  "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
  "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
  "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
] as const;

export type StateCode = (typeof STATE_CODES)[number];

export type OfficialLink = { readonly href: string; readonly label: string };

/** `full`: certified ballot, county maps and profiles. `federal`: Congress, FEC filings, local offices and news only. */
export type StateGuide = "full" | "federal";

type BaseStateConfig = {
  readonly code: StateCode;
  readonly name: string;
  /** Lowercase path segment, as in `/states/ky`. */
  readonly slug: string;
  /** Two-digit Census FIPS code. */
  readonly fips: string;
  readonly enabled: true;
  readonly guide: StateGuide;
  /** U.S. House seats. A single at-large seat uses district `00`. */
  readonly houseDistricts: number;
  /** IANA zones the state spans, earliest poll closing first. */
  readonly timeZones: readonly [string, ...string[]];
  /** Zone for timestamps shown on the site. */
  readonly displayTimeZone: string;
  /** General election day, `YYYY-MM-DD`, for the current cycle. Federal law sets one day for every state. */
  readonly generalElection: string;
  readonly cycle: number;
  /** The state's official election website, from the USAGov directory. */
  readonly electionOffice: OfficialLink;
  /** Official page where voters look up where to vote. Linked only; the site keeps no polling data. */
  readonly voterInfo: OfficialLink;
  /**
   * How this state's shape is fitted and labeled. Other states use
   * {@link GENERIC_MAP_HINTS}. Kentucky's values are the ones the map used
   * before they lived here.
   */
  readonly mapHints: MapHints;
};

/** States with the full guide. Their county files are checked in under `public/geo/counties`. */
export type FullGuideCode = "KY";

export type FullStateConfig = BaseStateConfig & {
  readonly code: FullGuideCode;
  readonly guide: "full";
  /** Local poll closing time, 24-hour `HH:MM`. */
  readonly pollsClose: string;
  readonly results: {
    /** Unofficial election-night page. */
    readonly live: OfficialLink;
    /** Certified results page linked as “See official results”. */
    readonly official: OfficialLink;
    /** Short name used beside certified totals. */
    readonly sourceName: string;
  };
  /** Secretary of State candidate filing list. */
  readonly filings: { readonly name: string; readonly href: string };
  /** Largest counties, offered as one-tap picks on Home and My races. */
  readonly quickCounties: readonly string[];
  readonly map: {
    /** Congressional districts, 120th Congress lines. */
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
    /** No county file is checked in for this state yet. */
    readonly counties: null;
  };
};

export type StateConfig = FullStateConfig | FederalStateConfig;

export type MapHints = {
  /** Padding when the districts are fitted into the map view. */
  readonly fitPad: number;
  /** Scale longitude by the state's middle latitude so the shape stays proportional. */
  readonly localLatitude: boolean;
  /** District codes whose numbers use the compact label. */
  readonly compactLabelDistricts: readonly string[];
  /** Skip the shared House legend. Kentucky's map has its own instruction. */
  readonly hideHouseLegend: boolean;
};

/** Fit used for every state without its own hints. */
export const GENERIC_MAP_HINTS: MapHints = {
  fitPad: 20,
  localLatitude: false,
  compactLabelDistricts: [],
  hideHouseLegend: false,
};

const CYCLE = 2026;
/** First Tuesday after the first Monday in November, 2 U.S.C. 7. */
const GENERAL_ELECTION = "2026-11-03";

/** FIPS code and time zones, earliest poll closing first, then the zone shown on the site. */
const FACTS: Record<StateCode, { fips: string; zones: readonly [string, ...string[]]; display?: string }> = {
  AL: { fips: "01", zones: ["America/Chicago"] },
  AK: { fips: "02", zones: ["America/Anchorage", "America/Adak"] },
  AZ: { fips: "04", zones: ["America/Phoenix"] },
  AR: { fips: "05", zones: ["America/Chicago"] },
  CA: { fips: "06", zones: ["America/Los_Angeles"] },
  CO: { fips: "08", zones: ["America/Denver"] },
  CT: { fips: "09", zones: ["America/New_York"] },
  DE: { fips: "10", zones: ["America/New_York"] },
  FL: { fips: "12", zones: ["America/New_York", "America/Chicago"] },
  GA: { fips: "13", zones: ["America/New_York"] },
  HI: { fips: "15", zones: ["Pacific/Honolulu"] },
  ID: { fips: "16", zones: ["America/Boise", "America/Los_Angeles"] },
  IL: { fips: "17", zones: ["America/Chicago"] },
  IN: { fips: "18", zones: ["America/Indiana/Indianapolis", "America/Chicago"] },
  IA: { fips: "19", zones: ["America/Chicago"] },
  KS: { fips: "20", zones: ["America/Chicago", "America/Denver"] },
  KY: { fips: "21", zones: ["America/New_York", "America/Chicago"] },
  LA: { fips: "22", zones: ["America/Chicago"] },
  ME: { fips: "23", zones: ["America/New_York"] },
  MD: { fips: "24", zones: ["America/New_York"] },
  MA: { fips: "25", zones: ["America/New_York"] },
  MI: { fips: "26", zones: ["America/Detroit", "America/Menominee"] },
  MN: { fips: "27", zones: ["America/Chicago"] },
  MS: { fips: "28", zones: ["America/Chicago"] },
  MO: { fips: "29", zones: ["America/Chicago"] },
  MT: { fips: "30", zones: ["America/Denver"] },
  NE: { fips: "31", zones: ["America/Chicago", "America/Denver"] },
  NV: { fips: "32", zones: ["America/Los_Angeles"] },
  NH: { fips: "33", zones: ["America/New_York"] },
  NJ: { fips: "34", zones: ["America/New_York"] },
  NM: { fips: "35", zones: ["America/Denver"] },
  NY: { fips: "36", zones: ["America/New_York"] },
  NC: { fips: "37", zones: ["America/New_York"] },
  ND: { fips: "38", zones: ["America/Chicago", "America/Denver"] },
  OH: { fips: "39", zones: ["America/New_York"] },
  OK: { fips: "40", zones: ["America/Chicago"] },
  OR: { fips: "41", zones: ["America/Boise", "America/Los_Angeles"], display: "America/Los_Angeles" },
  PA: { fips: "42", zones: ["America/New_York"] },
  RI: { fips: "44", zones: ["America/New_York"] },
  SC: { fips: "45", zones: ["America/New_York"] },
  SD: { fips: "46", zones: ["America/Chicago", "America/Denver"] },
  TN: { fips: "47", zones: ["America/New_York", "America/Chicago"], display: "America/Chicago" },
  TX: { fips: "48", zones: ["America/Chicago", "America/Denver"] },
  UT: { fips: "49", zones: ["America/Denver"] },
  VT: { fips: "50", zones: ["America/New_York"] },
  VA: { fips: "51", zones: ["America/New_York"] },
  WA: { fips: "53", zones: ["America/Los_Angeles"] },
  WV: { fips: "54", zones: ["America/New_York"] },
  WI: { fips: "55", zones: ["America/Chicago"] },
  WY: { fips: "56", zones: ["America/Denver"] },
};

const OFFICES = electionOffices.offices as Record<StateCode, string>;

/** Source line for {@link StateConfig.electionOffice}. */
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

export const STATES: Readonly<Record<StateCode, StateConfig>> = Object.fromEntries(
  STATE_CODES.map((code) => [code, code === "KY" ? KENTUCKY : federalState(code)]),
) as Record<StateCode, StateConfig>;

/** The state highlighted when none is selected. */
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

/** Postal code from a query value such as `?state=ca`. Unknown or missing values return null. */
export function stateFromParam(value: string | string[] | undefined | null): StateCode | null {
  const raw = (Array.isArray(value) ? value[0] : value)?.trim().toUpperCase() ?? "";
  return isStateCode(raw) ? raw : null;
}

export function enabledStates(): StateConfig[] {
  return STATE_CODES.map((code) => STATES[code]).filter((state) => state.enabled);
}

/** States with the certified ballot guide, county maps and profiles. */
export function fullGuideStates(): FullStateConfig[] {
  return enabledStates().filter((state): state is FullStateConfig => state.guide === "full");
}

export function hasFullGuide(state: StateConfig): state is FullStateConfig {
  return state.guide === "full";
}

/** Two-digit House district codes, `01` to `NN`, or `00` for an at-large seat. */
export function houseDistrictCodes(state: Pick<StateConfig, "houseDistricts">): string[] {
  if (state.houseDistricts === 1) return ["00"];
  return Array.from({ length: state.houseDistricts }, (_, index) => String(index + 1).padStart(2, "0"));
}

/** Senate race first, then House districts in order. */
export function federalRaceIds(state: Pick<StateConfig, "code" | "cycle" | "houseDistricts">, cycle = state.cycle): string[] {
  return [
    `${cycle}-senate-${state.code}`,
    ...houseDistrictCodes(state).map((district) => `${cycle}-house-${state.code}-${district}`),
  ];
}

/** True for `{year}-senate-ST` and `{year}-house-ST-DD` ids inside the state's districts. */
export function isFederalRaceIdFor(state: Pick<StateConfig, "code" | "houseDistricts">, raceId: string): boolean {
  const match = /^\d{4}-(?:senate-([A-Z]{2})|house-([A-Z]{2})-(\d{2}))$/.exec(raceId);
  if (!match) return false;
  if (match[1]) return match[1] === state.code;
  return match[2] === state.code && houseDistrictCodes(state).includes(match[3]);
}

/** The state of a valid `{year}-senate-ST` or `{year}-house-ST-DD` id in one of the 50 states. */
export function stateForFederalRaceId(raceId: string): StateConfig | null {
  const match = /^\d{4}-(?:senate|house)-([A-Z]{2})(?:-\d{2})?$/.exec(raceId);
  if (!match || !isStateCode(match[1])) return null;
  const state = STATES[match[1]];
  return isFederalRaceIdFor(state, raceId) ? state : null;
}

export function statePath(state: Pick<StateConfig, "slug">): string {
  return `/states/${state.slug}`;
}

/** Map fit and label rules for a postal code. Unknown codes keep the generic fit. */
export function mapHintsFor(postal: string): MapHints {
  return isStateCode(postal) ? STATES[postal].mapHints : GENERIC_MAP_HINTS;
}

/**
 * Character class for House district numbers 1 through N, when N is 2–9.
 * At-large states and states with 10 or more districts return null.
 */
export function houseDistrictDigitClass(state: Pick<StateConfig, "houseDistricts">): string | null {
  if (state.houseDistricts < 2 || state.houseDistricts > 9) return null;
  return `1-${state.houseDistricts}`;
}

/**
 * House district digit named in a question, such as "District 3" or "district 03".
 * The capture is the same one the Kentucky Ask check used: one digit, 1 through
 * the state's House count.
 */
export function mentionedHouseDistrict(message: string, state: Pick<StateConfig, "houseDistricts"> = stateConfig()): string | null {
  const digits = houseDistrictDigitClass(state);
  if (!digits) return null;
  const match = new RegExp(`\\bdistrict\\s+0?([${digits}])\\b`, "i").exec(message);
  return match?.[1] ?? null;
}
