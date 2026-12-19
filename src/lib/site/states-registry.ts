import metadata from "../../content/state-facts.json";
import electionOffices from "../../../data/state-election-offices.json";
export type StateCode = keyof typeof metadata;
export const STATE_CODES: readonly StateCode[] = Object.keys(metadata) as StateCode[];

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

export const GENERIC_MAP_HINTS: MapHints = {
  fitPad: 20,
  localLatitude: false,
  compactLabelDistricts: [],
  hideHouseLegend: false,
};

const CYCLE = 2026;
const GENERAL_ELECTION = "2026-11-03";


const OFFICES = electionOffices.offices as Record<StateCode, string>;

export const ELECTION_OFFICE_SOURCE = {
  name: electionOffices.source,
  href: electionOffices.sourceUrl,
  retrievedAt: electionOffices.retrievedAt,
} as const;

function federalState(code: StateCode): FederalStateConfig {
  const facts = metadata[code];
  const { name, seats, zones: [first, ...rest] } = facts;
  if (!first) throw new Error(`Missing time zone for ${code}`);
  const office = { href: OFFICES[code], label: `${name} official election website` };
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
    map: { districts: `/geo/cd120/${code}.json`, counties: null },
    mapHints: GENERIC_MAP_HINTS,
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

const guides: Partial<Record<StateCode, FullStateConfig>> = { KY: KENTUCKY };

export const STATES: Readonly<Record<StateCode, StateConfig>> = Object.fromEntries(
  STATE_CODES.map((code) => [code, guides[code] ?? federalState(code)]),
) as Record<StateCode, StateConfig>;
