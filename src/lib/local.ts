import { default as categories } from "../data/government-types.json";
import { governmentDisplayName as displayName, slug } from "./site";
import { default as directory } from "../../data/local-governments/index.json";
import { STATE_CODES, isStateCode, type StateCode, stateOptions } from "./model";
import { default as inventory } from "../../data/local-offices-by-state.json";
export { displayName };
type GovernmentCategory = "county" | "municipal" | "township" | "special" | "school" | "dependent-school";
export type GovernmentType = Exclude<GovernmentCategory, "dependent-school">;
export const GOVERNMENT_TYPES = categories as ReadonlyArray<{
  id: GovernmentType;
  label: string;
  plural: string;
  categories: readonly GovernmentCategory[];
}>;
type DirectorySource = { id: string; name: string; url: string; license: string; asOf: string; covers: string; };
type DirectoryState = {
  name: string;
  total: number;
  counts: Record<GovernmentCategory, number>;
  counties: number;
  countiesWithBoardOffices: number;
  boardOffices: number;
  unitsWithCouncilOffices: number;
  councilOffices: number;
  dormant: number;
};
type DirectoryIndex = {
  asOf: string;
  workbook: { file: string; sha256: string; preparedBy: string; note: string; };
  sources: DirectorySource[];
  totals: Record<string, number>;
  states: Record<string, DirectoryState>;
};
const INDEX = directory as unknown as DirectoryIndex;
export const DIRECTORY_AS_OF: string = INDEX.asOf;
export const DIRECTORY_SOURCES: readonly DirectorySource[] = INDEX.sources;
export const DIRECTORY_CENSUS_URL = INDEX.sources[0]?.url ?? "https://www.census.gov/data/datasets/2026/econ/gus/public-use-files.html";
type StateFile = {
  code: string;
  name: string;
  categories: GovernmentCategory[];
  counties: string[];
  geoids: string[];
  types: string[];
  bodies: string[];
  bases: string[];
  parents: string[];
  rows: Array<[string, number, number, number, number, number, string, string, number, number, number]>;
  councils: Array<[string[], number[]]>;
  councilUrls: string[];
  boards: Array<[number, Array<[string, number, string]>, number[]]>;
  boardSources: string[];
};
type CouncilOffices = { total: number; groups: Array<{ title: string; seats: number; }>; sources: string[]; };
export type Government = {
  id: string;
  name: string;
  rawName: string;
  type: GovernmentType;
  category: GovernmentCategory;
  kind: string;
  county: string | null;
  body: string | null;
  basis: string | null;
  website: string | null;
  parent: string | null;
  dormant: boolean;
  council: CouncilOffices | null;
};
export type CountyBoard = { county: string; offices: Array<{ title: string; seats: number; method: string; }>; sources: string[]; };
type GovernmentQuery = { q?: string; county?: string; type?: GovernmentType | ""; kind?: string; page?: number; pageSize?: number; };
export type GovernmentPage = {
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  first: number;
  last: number;
  items: Government[];
};
export const PAGE_SIZE = 25;
export const MAX_QUERY_LENGTH = 80;
const TYPE_OF_CATEGORY = new Map<GovernmentCategory, GovernmentType>(GOVERNMENT_TYPES.flatMap(type => type.categories.map(category => [category, type.id] as const)));

export function governmentType(id: string | null | undefined): GovernmentType | null {
  return GOVERNMENT_TYPES.find(type => type.id === id)?.id ?? null;
}

export function typeLabel(id: GovernmentType): string {
  return GOVERNMENT_TYPES.find(type => type.id === id)?.label ?? id;
}
const loaders = new Map<string, Promise<LoadedState>>();

async function loadFile(code: string): Promise<StateFile> {
  const mod = (await import(`../../data/local-governments/${code.toLowerCase()}.json`)) as { default?: StateFile; } & StateFile;
  return (mod.default ?? mod) as StateFile;
}
export type LoadedState = { code: StateCode; name: string; file: StateFile; haystack: string[]; kinds: string[]; };

export function loadGovernments(code: string): Promise<LoadedState> | null {
  const upper = code.toUpperCase();
  if (!isStateCode(upper) || !INDEX.states[upper]) return null;
  let loaded = loaders.get(upper);
  if (!loaded) {
    loaded = loadFile(upper).then(file => ({
      code: upper,
      name: file.name,
      file,
      haystack: file.rows.map(row => `${row[0]} ${file.types[row[3]] ?? ""}`.toLowerCase()),
      kinds: file.types.slice().sort((a, b) => a.localeCompare(b, "en"))
    }));
    loaded.catch(() => loaders.delete(upper));
    loaders.set(upper, loaded);
  }
  return loaded;
}

export function governmentSummary(code: string): (DirectoryState & {
  code: StateCode;
  byType: Array<{ id: GovernmentType; label: string; plural: string; count: number; }>;
}) | null {
  const upper = code.toUpperCase();
  const row = isStateCode(upper) ? INDEX.states[upper] : undefined;
  if (!row || !isStateCode(upper)) return null;
  return {
    ...row,
    code: upper,
    byType: GOVERNMENT_TYPES.map(type => ({
      id: type.id,
      label: type.label,
      plural: type.plural,
      count: type.categories.reduce((sum, category) => sum + (row.counts[category] ?? 0), 0)
    }))
  };
}

export function directoryStateCodes(): StateCode[] {
  return STATE_CODES.filter(code => INDEX.states[code]);
}

export function websiteHref(stored: string): string | null {
  if (!stored) return null;
  const href = /^https:\/\//.test(stored) ? stored : `http://${stored}`;
  if (/[\s"'<>\\]/.test(href)) return null;
  try {
    const url = new URL(href);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

export function websiteLabel(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}
const SEAT_SUFFIX = /,?\s+(?:district|ward|seat|position|place|zone|area|precinct|division|subdistrict|post|group)\s+[\w.-]+$/i;

function councilOffices(file: StateFile, index: number): CouncilOffices | null {
  const entry = index >= 0 ? file.councils[index] : undefined;
  if (!entry) return null;
  const groups = new Map<string, number>();
  for (const title of entry[0]) {
    const key = title.replace(SEAT_SUFFIX, "");
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  return {
    total: entry[0].length,
    groups: [...groups].map(([title, seats]) => ({ title, seats })),
    sources: entry[1].map(i => file.councilUrls[i]).filter((url): url is string => Boolean(url && /^https?:\/\//.test(url)))
  };
}

function decode(state: LoadedState, row: StateFile["rows"][number]): Government {
  const { file } = state;
  const category = file.categories[row[2]] as GovernmentCategory;
  return {
    id: row[7],
    name: displayName(row[0]),
    rawName: row[0],
    type: TYPE_OF_CATEGORY.get(category) ?? "special",
    category,
    kind: file.types[row[3]] ?? "",
    county: row[1] >= 0 ? file.counties[row[1]] ?? null : null,
    body: row[4] >= 0 ? file.bodies[row[4]] ?? null : null,
    basis: row[5] >= 0 ? file.bases[row[5]] ?? null : null,
    website: websiteHref(row[6]),
    parent: row[8] >= 0 && file.parents[row[8]] ? displayName(file.parents[row[8]] as string) : null,
    dormant: row[9] === 1,
    council: councilOffices(file, row[10])
  };
}

function countyIndex(state: LoadedState, county: string | null | undefined): number | null {
  if (!county) return null;
  const index = state.file.counties.indexOf(county);
  return index >= 0 ? index : null;
}

export function cleanQuery(value: unknown): string {
  const text = typeof value === "string" ? value : "";
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
}

export function searchGovernments(state: LoadedState, query: GovernmentQuery = {}): GovernmentPage {
  const { file } = state;
  const words = cleanQuery(query.q).toLowerCase().split(" ").filter(Boolean);
  const county = countyIndex(state, query.county);
  const wanted = query.type ? GOVERNMENT_TYPES.find(type => type.id === query.type) : undefined;
  const categories = wanted ? new Set<number>(wanted.categories.map(category => file.categories.indexOf(category))) : null;
  const kind = query.kind ? file.types.indexOf(query.kind) : null;
  const impossible = query.county && county === null || query.kind && kind === -1 || query.type && !wanted;
  const matches: number[] = [];
  if (!impossible) {
    for (let i = 0; i < file.rows.length; i++) {
      const row = file.rows[i] as StateFile["rows"][number];
      if (county !== null && row[1] !== county) continue;
      if (categories && !categories.has(row[2])) continue;
      if (kind !== null && kind >= 0 && row[3] !== kind) continue;
      const text = state.haystack[i] as string;
      if (words.every(word => text.includes(word))) matches.push(i);
    }
  }
  const pageSize = Math.min(Math.max(1, Math.floor(query.pageSize ?? PAGE_SIZE)), 100);
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(Math.max(1, Math.floor(query.page ?? 1) || 1), pages);
  const slice = matches.slice((page - 1) * pageSize, page * pageSize);
  return {
    total: matches.length,
    page,
    pages,
    pageSize,
    first: matches.length ? (page - 1) * pageSize + 1 : 0,
    last: (page - 1) * pageSize + slice.length,
    items: slice.map(i => decode(state, file.rows[i] as StateFile["rows"][number]))
  };
}

export function countByType(state: LoadedState, query: Omit<GovernmentQuery, "type" | "page"> = {}): Record<GovernmentType, number> {
  const out = Object.fromEntries(GOVERNMENT_TYPES.map(type => [type.id, 0])) as Record<GovernmentType, number>;
  for (const type of GOVERNMENT_TYPES) out[type.id] = searchGovernments(state, { ...query, type: type.id, pageSize: 1 }).total;
  return out;
}

export function countyBoard(state: LoadedState, county: string | null | undefined): CountyBoard | null {
  const index = countyIndex(state, county);
  if (index === null) return null;
  const entry = state.file.boards.find(board => board[0] === index);
  if (!entry) return null;
  return {
    county: state.file.counties[index] as string,
    offices: entry[1].map(([title, seats, method]) => ({ title, seats, method })),
    sources: entry[2].map(i => state.file.boardSources[i]).filter((source): source is string => Boolean(source))
  };
}

export function countyGovernment(state: LoadedState, county: string | null | undefined): Government | null {
  const index = countyIndex(state, county);
  if (index === null) return null;
  const row = state.file.rows.find(candidate => candidate[1] === index && candidate[2] === state.file.categories.indexOf("county"));
  return row ? decode(state, row) : null;
}

export function countyNames(state: LoadedState): string[] {
  return state.file.counties.slice().sort((a, b) => a.localeCompare(b, "en"));
}

export function governmentsHref(code: string, query: {
  q?: string;
  county?: string;
  type?: string;
  kind?: string;
  page?: number;
} = {}): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.county) params.set("county", query.county);
  if (query.type) params.set("type", query.type);
  if (query.kind) params.set("kind", query.kind);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  const search = params.toString();
  return `/states/${code.toLowerCase()}/local-governments${search ? `?${search}` : ""}`;
}
export const LOCAL_CATEGORIES = [{ id: "county", label: "County" }, { id: "city", label: "City" }, { id: "judicial", label: "Judicial" }, { id: "school", label: "School" }, { id: "special", label: "Special Districts" }] as const;
export type LocalCategory = (typeof LOCAL_CATEGORIES)[number]["id"];
export type LocalOffice = { id: string; category: LocalCategory; name: string; note: string | null; onlyCounty: string | null; };
type StateLocalOffices = { code: string; name: string; offices: LocalOffice[]; sources: string[]; };
type InventoryRow = { offices: Record<string, string>; specials: string[]; sources: string; };
const HEADINGS: Record<string, LocalCategory> = {
  COUNTY: "county",
  BOROUGH: "county",
  PARISH: "county",
  "CITY, TOWN OR TOWNSHIP": "city",
  "JUDICIAL OFFICES": "judicial",
  "SCHOOLS AND EDUCATION": "school"
};
const ONLY_COUNTY: Record<string, Record<string, string>> = {
  KY: { "Louisville Metro Council member and mayor": "Jefferson", "Lexington-Fayette mayor and Urban County Council member": "Fayette" }
};
const rows = inventory as Record<string, InventoryRow>;

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function splitNote(text: string): { name: string; note: string | null; } {
  const match = /^(.*\S)\s*\(([^()]+)\)\.?$/.exec(text.trim());
  if (!match) return { name: text.trim().replace(/\.$/, ""), note: null };
  return { name: match[1], note: match[2] };
}

function special(text: string): { name: string; note: string | null; } {
  const match = /^([^:]{1,60}):\s*(.+?)\.?$/.exec(text.trim());
  if (match) return {
    name: match[2],
    note: `Elected: ${match[1].toLowerCase()}`
  };
  return splitNote(text);
}
const CODES: Record<string, string> = Object.fromEntries(stateOptions().filter(({ name }) => name in rows).map(({ postal, name }) => [postal, name]));

export function localOfficeStates(): string[] {
  return Object.keys(CODES).sort();
}

export function localOffices(code: string): StateLocalOffices | null {
  const name = CODES[code.toUpperCase()];
  const row = name ? rows[name] : undefined;
  if (!name || !row) return null;
  const only = ONLY_COUNTY[code.toUpperCase()] ?? {};
  const offices: LocalOffice[] = [];
  const seen = new Set<string>();
  const add = (category: LocalCategory, parts: { name: string; note: string | null; }, raw: string) => {
    let id = `${category}-${slug(parts.name).slice(0, 60)}`;
    while (seen.has(id)) id += "-x";
    seen.add(id);
    offices.push({ id, category, name: capital(parts.name), note: parts.note, onlyCounty: only[raw.trim()] ?? null });
  };
  for (const [heading, text] of Object.entries(row.offices)) {
    const category = HEADINGS[heading];
    if (!category || !text.trim()) continue;
    for (const part of text.split(" / ")) {
      if (part.trim()) add(category, splitNote(part), part);
    }
  }
  for (const text of row.specials) add("special", special(text), text);
  return {
    code: code.toUpperCase(),
    name,
    offices,
    sources: row.sources.split("·").map(item => item.trim()).filter(Boolean)
  };
}

export function countyOffices(code: string, county: string): LocalOffice[] {
  return (localOffices(code)?.offices ?? []).filter(office => !office.onlyCounty || office.onlyCounty === county);
}
