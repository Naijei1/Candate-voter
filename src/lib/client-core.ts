import directory from "../../data/client-directory.json";
import { STATE_NAMES } from "./state-names";
import { versioned } from "./hero-version";
import type { PostalCode } from "./region";
import { normalizeRegionId, seatCounts, senateClasses, displayZone } from "./region";
import type { IconName } from "@/components/ui";
export type FederalOffice = "president" | "senate" | "house";
export type Race = { raceId: string; office: FederalOffice; cycle: number | null; state: string | null; district: string | null; title: string; jurisdiction: string; sourceUrl: string | null; updatedAt: string | null; empty?: boolean; hasCandidates?: boolean; electionStage?: "primary" | "general" | "special" | "runoff" | null; };
export function shouldPlayFilm(input: { tabHidden: boolean; heroOnScreen: boolean; }): boolean { return !input.tabHidden && input.heroOnScreen; }
export type StateCode = PostalCode;
export type OfficialLink = { readonly href: string; readonly label: string; };
export type StateGuide = "full" | "federal";
type BaseStateConfig = { readonly code: StateCode; readonly name: string; readonly slug: string; readonly fips: string; readonly enabled: true; readonly guide: StateGuide; readonly houseDistricts: number; readonly timeZones: readonly [string, ...string[]]; readonly displayTimeZone: string; readonly generalElection: string; readonly cycle: number; readonly electionOffice: OfficialLink; readonly voterInfo: OfficialLink; readonly mapHints: MapHints; };
export type FullGuideCode = "KY";
export type FullStateConfig = BaseStateConfig & { readonly code: FullGuideCode; readonly guide: "full"; readonly pollsClose: string; readonly results: { readonly live: OfficialLink; readonly official: OfficialLink; readonly sourceName: string; }; readonly filings: { readonly name: string; readonly href: string; }; readonly quickCounties: readonly string[]; readonly map: { readonly districts: string; readonly counties: string; }; };
export type FederalStateConfig = BaseStateConfig & { readonly guide: "federal"; readonly pollsClose: null; readonly results: null; readonly filings: null; readonly quickCounties: readonly []; readonly map: { readonly districts: string; readonly counties: null; }; };
export type StateConfig = FullStateConfig | FederalStateConfig;
export type MapHints = { readonly fitPad: number; readonly localLatitude: boolean; readonly compactLabelDistricts: readonly string[]; readonly hideHouseLegend: boolean; };
export const CYCLE = 2026;
export const DEFAULT_STATE = "KY" satisfies StateCode;
export function isStateCode(value: string): value is StateCode { return Object.prototype.hasOwnProperty.call(seatCounts, value); }
export const firstParam = (value: string | string[] | null | undefined) => Array.isArray(value) ? value[0] : value ?? undefined;
export function stateFromParam(value: string | string[] | undefined | null): StateCode | null { const raw = normalizeRegionId("state", firstParam(value)) ?? ""; return isStateCode(raw) ? raw : null; }
export function collapseRepeatedParty(text: string): string { return text.replace(/\b([A-Z][a-z]+(?:-[A-Z][a-z]+)*)(?:\s+\1)+\s+\(([A-Za-z][A-Za-z0-9/]{1,8})\)/g, "$1 ($2)"); }
const DAY_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export function calendarDay(value: string | Date, timeZone = displayZone(DEFAULT_STATE)): string { const text = value instanceof Date ? value.toISOString() : value.trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text; const date = new Date(text); if (Number.isNaN(date.getTime())) { const match = /^(\d{4}-\d{2}-\d{2})/.exec(text); return match?.[1] ?? text; } return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date); }
export const dayLabel = (value: string) => formatDay(value, DAY_FORMAT);
export function formatDay(value: string, formatter: Intl.DateTimeFormat): string { const day = calendarDay(value); const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day); if (!match) return value; const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))); return formatter.format(date); }
const postalNames: Record<string,string> = { ...STATE_NAMES, PR: "Puerto Rico", VI: "U.S. Virgin Islands", AS: "American Samoa", GU: "Guam", MP: "Northern Mariana Islands" };
export function stateName(postal: string): string { return postalNames[postal] ?? postal; }
export function isPostalState(value: string): boolean { return Object.prototype.hasOwnProperty.call(postalNames, value); }
export function stateOptions(): Array<{ postal: string; name: string; }> { return Object.entries(postalNames).map(([postal, name]) => ({ postal, name })).sort((a, b) => a.name.localeCompare(b.name, "en")); }
const SINGLE_SEAT_POSTALS = new Set(["AK", "AS", "DC", "DE", "GU", "MP", "ND", "PR", "SD", "VI", "VT", "WY"]);
export const HOUSE_SEATS = seatCounts;
export function houseDistrictCodes(state: string | Pick<StateConfig, "houseDistricts">): string[] { const seats = typeof state === "string" ? HOUSE_SEATS[state] : state.houseDistricts; if (seats === 1) return ["00"]; return Array.from({ length: seats ?? 0 }, (_, index) => String(index + 1).padStart(2, "0")); }
export const HOUSE_ID = /^(\d{4})-house-([A-Z]{2})-(\d{2})$/;
export function isSingleSeat(state: string | null | undefined): boolean { return state != null && SINGLE_SEAT_POSTALS.has(state); }
export function canonicalDistrict(state: string | null | undefined, district: string | null | undefined): string | null { if (!district) return district ?? null; if (isSingleSeat(state)) return "00"; return district; }
export function canonicalRaceId(raceId: string): string { const match = HOUSE_ID.exec(raceId); if (!match) return raceId; const district = canonicalDistrict(match[2], match[3]); return `${match[1]}-house-${match[2]}-${district}`; }
export function houseContestTitle(state: string, district: string): string { return `U.S. House, ${houseContestJurisdiction(state, district)}`; }
export function houseContestJurisdiction(state: string, district: string): string { const name = stateName(state); if (district === "00" && isSingleSeat(state)) return `${name} at-large`; if (district === "00") return name; return `${name} District ${Number(district)}`; }
export function contestFields(state: string, district: string | null) { const office = district === null ? "senate" : "house"; const jurisdiction = district === null ? stateName(state) : houseContestJurisdiction(state, district); const title = `U.S. ${district === null ? "Senate" : "House"}, ${jurisdiction}`; return { office, state, district, title, jurisdiction } as const; }
export const MIN_CYCLE = 1980;
export const MAX_CYCLE = 2100;
export function parseCycle(value: string): number | null { const parsed = Number(value.trim()); if (!Number.isInteger(parsed) || parsed < MIN_CYCLE || parsed > MAX_CYCLE) { return null; } return parsed; }
export function regularSenateClass(cycle: number): 1 | 2 | 3 | null { if (parseCycle(String(cycle)) == null) return null; if (cycle % 6 === 2) return 1; if (cycle % 6 === 4) return 2; if (cycle % 6 === 0) return 3; return null; }
const CLASS_STATES: Record<1 | 2 | 3, readonly string[]> = senateClasses;
const CLASS_SETS: Record<1 | 2 | 3, ReadonlySet<string>> = { 1: new Set(CLASS_STATES[1]), 2: new Set(CLASS_STATES[2]), 3: new Set(CLASS_STATES[3]) };
export function senateSeatUp(state: string, cycle: number): boolean { const senateClass = regularSenateClass(cycle); if (senateClass == null) return false; return CLASS_SETS[senateClass].has(state); }
export const SENATE_SPECIALS: Record<number, readonly string[]> = { 2026: ["FL", "OH"] };
export function senateContestUp(state: string, cycle: number): boolean { return senateSeatUp(state, cycle) || (SENATE_SPECIALS[cycle] ?? []).includes(state); }
export const SENATE_ID = /^(\d{4})-senate-([A-Z]{2})$/;
export function expectedRaceById(raceId: string): Race | null { const canonical = canonicalRaceId(raceId); const house = HOUSE_ID.exec(canonical); if (house) { const [, year, state, district] = house; if (!onHouseBallot(Number(year)) || !houseDistrictCodes(state).includes(district)) return null; return contestStub(Number(year), state, district); }
  const senate = SENATE_ID.exec(canonical); if (!senate) return null; const [, year, state] = senate; const cycle = Number(year); return senateContestUp(state, cycle) ? contestStub(cycle, state) : null; }
export function onHouseBallot(cycle: number): boolean { return parseCycle(String(cycle)) != null && cycle % 2 === 0; }
export function contestStub(cycle: number, state: string, district: string | null = null): Race { const contest = { cycle, ...contestFields(state, district) }; return { raceId: buildRaceId(contest), ...contest, sourceUrl: fecContestSearchUrl(contest), updatedAt: null, empty: true }; }
export function buildRaceId(input: { office: FederalOffice; cycle: number; state: string | null; district: string | null; }): string { if (input.office === "president") return `${input.cycle}-president`; if (input.office === "senate") return `${input.cycle}-senate-${input.state}`; return `${input.cycle}-house-${input.state}-${input.district}`; }
export function fecContestSearchUrl(input: { office: FederalOffice; cycle: number; state: string | null; district: string | null; }): string { const officeCode = input.office === "president" ? "P" : input.office === "senate" ? "S" : "H"; const url = new URL("https://www.fec.gov/data/candidates/"); url.searchParams.set("election_year", String(input.cycle));
  url.searchParams.set("office", officeCode); if (input.office !== "president" && input.state) { url.searchParams.set("state", input.state); } if (input.office === "house" && input.district) { url.searchParams.set("district", input.district); } return url.toString(); }
const RESOURCE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
export function isResourceId(value: string): boolean { return RESOURCE_ID.test(value); }
export const API_VERSION = 1;
export type Versioned<T> = T & { version: typeof API_VERSION; };
export type ZipLookupResponse = Versioned<{ zip: string; year: number; state: string | null; districts: { district: string; raceId: string; }[]; senateRaceId: string | null; raceIds: string[]; races: Race[]; }>;
export const ZIP_LOOKUP_TIMEOUT_MS = 8_000;
const ZIP = /^(\d{5})(?:-\d{4})?$/;
export type ZipLookupPayload = ZipLookupResponse;
type ZipLookupFailureReason = "timeout" | "unavailable" | "not_found" | "bad_request" | "bad_response";
export type ZipLookupResult = { ok: true; payload: ZipLookupPayload; } | { ok: false; reason: ZipLookupFailureReason; message: string | null; };
export function settleZipLookup(lookup: Promise<ZipLookupResult>, timeoutMs = ZIP_LOOKUP_TIMEOUT_MS): Promise<ZipLookupResult> { let timer: ReturnType<typeof setTimeout> | undefined; const timedOut = new Promise<ZipLookupResult>(resolve => { timer = setTimeout(() => { resolve({ ok: false, reason: "timeout", message: null }); }, timeoutMs); }); const guarded = lookup.then(result => result, () => ({ ok: false as const, reason: "unavailable" as const, message: null })); return Promise.race([guarded, timedOut]).finally(() => { if (timer) clearTimeout(timer); }); }
export function normalizeZip(input: string): string | null { const match = ZIP.exec(input.trim()); return match?.[1] ?? null; }
export function zipLookupErrorCopy(result: Extract<ZipLookupResult, { ok: false; }>): string { if (result.reason === "not_found") { return withZipNextStep(result.message ?? "No House district is published for that ZIP."); } if (result.reason === "bad_request") { return withZipNextStep(result.message ?? "Enter a 5-digit ZIP code."); } if (result.reason === "timeout") return "That lookup took too long."; if (result.reason === "bad_response") return "The lookup didn't return races we can show."; return "ZIP lookup isn't available right now."; }
function withZipNextStep(message: string): string { const text = message.trim().replace(/[.]+$/, ""); return `${text}. Check the ZIP or pick a state below.`; }
export function normalizeBasePath(value: string | undefined): string { if (!value) return ""; const trimmed = value.trim(); if (!trimmed || trimmed === "/") return ""; const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`; return withLeadingSlash.replace(/\/+$/, ""); }
export function basePathFromEnv(env?: Record<string, string | undefined>): string { return normalizeBasePath(env ? env.NEXT_PUBLIC_BASE_PATH : process.env.NEXT_PUBLIC_BASE_PATH); }
export function withBasePath(path: string, env?: Record<string, string | undefined>): string { const base = basePathFromEnv(env); const suffix = path.startsWith("/") ? path : `/${path}`; return `${base}${suffix}`; }
const allowedHostnames = new Set(["voter.naijei.com", "main.d253xhq1uabld3.amplifyapp.com"]);
export const cityPageviewEndpoint = "https://admin.naijei.com/api/city";
const staticPaths = new Set(directory.staticPaths);
const routeTemplates: ReadonlyArray<readonly [RegExp, string]> = directory.routeTemplates.map(({ source, flags, replacement }) => [new RegExp(source, flags), replacement]);
export function isGoatCounterHostname(hostname: string): boolean { return allowedHostnames.has(hostname); }
export function normalizeGoatCounterPath(pathname: string, basePath = ""): string { const appPath = basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`)) ? pathname.slice(basePath.length) : pathname; const path = appPath.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/"; if (staticPaths.has(path)) return path; for (const [pattern, template] of routeTemplates) { if (pattern.test(path)) return path.replace(pattern, template); } return "/:unknown"; }
type CityPageviewBrowser = { location: Pick<Location, "hostname" | "protocol">; navigator: { doNotTrack?: string | null; globalPrivacyControl?: boolean; }; doNotTrack?: string | null; };
export function sendCityPageview(path: string, browser: CityPageviewBrowser): void { const { location, navigator, doNotTrack } = browser; if (location.protocol !== "https:" || !isGoatCounterHostname(location.hostname)) return; if (navigator.doNotTrack === "1" || doNotTrack === "1" || navigator.globalPrivacyControl === true) return; void fetch(cityPageviewEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }), credentials: "omit", referrerPolicy: "no-referrer", keepalive: true }).catch(() => {}); }
type Section = typeof directory.sections[number] & { icon: IconName };
export function ordinal(n: number): string { const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"; return `${n}${tail}`; }
export const { mapLevels, newsLevels, newsLeans } = directory;
export const SECTIONS = directory.sections as Section[];
export const PRIMARY = SECTIONS.filter(({ id }) => ["map", "ask", "news", "money", "compare"].includes(id));
export const MORE = SECTIONS.filter(item => !PRIMARY.includes(item));
export function menuLabel(item: Section) { return ["media", "measures"].includes(item.id) ? item.label + " · Coming next" : item.label; }
export type SectionId = (typeof SECTIONS)[number]["id"];
export function section(id: SectionId): Section { return SECTIONS.find(item => item.id === id) as Section; }
export const HOME_NAV = directory.home as Omit<Section,"id">;
export const MOBILE_TAB_IDS = ["map", "ask", "news", "money"] as const satisfies ReadonlyArray<SectionId>;
export function sectionOf(pathname: string): SectionId | null { if (/^\/races\/[^/]+\/compare(\/|$)/.test(pathname) || /^\/compare(\/|$)/.test(pathname)) return "compare"; if (/^\/(states|ballot|local)(\/|$)/.test(pathname)) return "map"; if (/^\/ask(\/|$)/.test(pathname)) return "ask"; if (/^\/news(\/|$)/.test(pathname)) return "news"; if (/^\/finance(\/|$)/.test(pathname)) return "money"; if (/^\/(races|candidates)(\/|$)/.test(pathname)) return "races";
  if (/^\/affects-me(\/|$)/.test(pathname)) return "affects"; if (/^\/videos(\/|$)/.test(pathname)) return "media"; if (/^\/measures(\/|$)/.test(pathname)) return "measures"; return null; }
export type PartyKey = "rep" | "dem" | "ind" | "lib" | "kp" | "wi" | "oth";
export type PartyInfo = { key: PartyKey; tag: string; name: string; adjective: string; };
export function initials(name: string): string { const words = name.replace(/"[^"]*"/g, " ").replace(/\b[A-Z]\.\s*/g, " ").split(/\s+/).filter(Boolean); if (words.length === 0) return ""; const first = words[0][0] ?? ""; const last = words.length > 1 ? words[words.length - 1][0] ?? "" : ""; return `${first}${last}`.toUpperCase(); }
export type FollowType = "race" | "candidate" | "jurisdiction" | "measure" | "issue";
export type Follow = { userId: string; targetType: FollowType; targetId: string; createdAt: string; };
export const FOLLOW_LIMIT = 100;
export const FOLLOW_LIMIT_MESSAGE = `You can follow up to ${FOLLOW_LIMIT} races and candidates.`;
export function parseFollowType(value: unknown): FollowType | null { if (value === "race" || value === "candidate" || value === "jurisdiction" || value === "measure" || value === "issue") { return value; } return null; }
export function parseFollowId(value: unknown): string | null { if (typeof value !== "string") return null; const text = value.trim(); if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/.test(text)) return null; return text; }
export type Target = Pick<Follow, "targetType" | "targetId">;
export function followTarget(key: string, type?: FollowType): Target { const state = /^state-([A-Za-z]{2})$/i.exec(key); const bareState = type === "jurisdiction" ? /^([A-Za-z]{2})$/.exec(key) : null; const race = /^\d{4}-(senate|house)-[A-Za-z]{2}(-\d{2})?$/i.test(key); const targetType = parseFollowType(type) ?? (state ? "jurisdiction" : race ? "race" : "candidate"); const targetId = targetType === "jurisdiction" ? (state?.[1] ?? bareState?.[1] ?? key).toUpperCase() : key; return { targetType, targetId }; }
export function deviceKey({ targetType, targetId }: Target) { return targetType === "jurisdiction" ? `state-${targetId.toUpperCase()}` : targetId; }
export function matches(target: Target) { return (item: Target) => item.targetType === target.targetType && item.targetId === target.targetId; }
const endpoint = withBasePath("/api/v1/me/follows");
export async function writeFollow({ targetType, targetId }: Target, on: boolean) { try { const response = await fetch(endpoint, { method: on ? "PUT" : "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType, targetId }) }); if (response.ok) return null; if (response.status === 409) return FOLLOW_LIMIT_MESSAGE; } catch {} return "Could not update your watchlist. Please try again."; }
export async function loadFollows(device: () => Target[], signal: AbortSignal, onMerged?: (item: Target) => void) { const response = await fetch(endpoint, { cache: "no-store", signal }); if (!response.ok) throw new Error("Watchlist unavailable"); const { follows } = (await response.json()) as { follows: Target[]; }; let error: string | null = null;
  for (const item of device()) { if (signal.aborted) break; if (!parseFollowId(item.targetId) || follows.some(matches(item))) { onMerged?.(item); continue; } const failure = await writeFollow(item, true); if (!failure) { follows.push(item); onMerged?.(item); } else { error = failure; break; } } return { follows, error }; }
export function countySlug(name: string): string { return name.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

export const heroPoster = versioned(withBasePath("/video/vote-hero-poster.webp"));
export const smallHeroPoster = versioned(withBasePath("/video/vote-hero-poster-800.webp"));
export const heroPosterSet = `${smallHeroPoster} 800w, ${heroPoster} 1600w`;
export const heroWebm = versioned(withBasePath("/video/vote-hero.webm"));
export const heroMp4 = versioned(withBasePath("/video/vote-hero.mp4"));

