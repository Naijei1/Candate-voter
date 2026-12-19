import { default as facts } from "../../data/state-facts.json";
import { type Race, type Candidate, type FederalOffice, type Filing } from "../types";
import { partyCode, partyLabel } from "../format";
import { type VoterRepository } from "./repository";
import { envText } from "@/lib/core/index";
import { buildRaceId, fecContestSearchUrl } from "../finance/fec";
const STATE_NAMES: Record<string, string> = { ...Object.fromEntries(Object.entries(facts).map(([code, row]) => [code, row.name])), DC: "District of Columbia", PR: "Puerto Rico", VI: "U.S. Virgin Islands", AS: "American Samoa", GU: "Guam", MP: "Northern Mariana Islands" };
export function stateName(postal: string): string { return STATE_NAMES[postal] ?? postal; }
export function isPostalState(value: string): boolean { return Object.prototype.hasOwnProperty.call(STATE_NAMES, value); }
export function stateOptions(): Array<{ postal: string; name: string }> { return Object.entries(STATE_NAMES).map(([postal, name]) => ({ postal, name })).sort((a, b) => a.name.localeCompare(b.name, "en")); }
export function candidateStatesFromEnv(value = process.env.CANDATE_STATES): ReadonlySet<string> | undefined { if (!value?.trim()) return undefined; return new Set(value.split(",").map((state) => state.trim().toUpperCase()).filter(Boolean)); }
export function includesCandidateState(states: ReadonlySet<string> | undefined, state: string | null): boolean { return states === undefined || (state !== null && states.has(state)); }
const SINGLE_SEAT_POSTALS = new Set(["AK", "AS", "DC", "DE", "GU", "MP", "ND", "PR", "SD", "VI", "VT", "WY"]); export const HOUSE_SEATS: Record<string, number> = Object.fromEntries(Object.entries(facts).map(([code, row]) => [code, row.seats])); export const HOUSE_SEATS_TOTAL = 435;

export function houseDistrictCodes(state: string): string[] { const seats = HOUSE_SEATS[state]; if (seats == null || seats < 1) return []; if (seats === 1) return ["00"]; const codes: string[] = []; for (let district = 1; district <= seats; district += 1) {
    codes.push(String(district).padStart(2, "0")); } return codes; }
export function isListedHouseDistrict(state: string | null | undefined, district: string | null | undefined): boolean { if (!state || !district) return false; if (houseDistrictCodes(state).includes(district)) return true; return isSingleSeat(state) && district === "00"; }
const HOUSE_RACE_ID = /^(\d{4})-house-([A-Z]{2})-(\d{2})$/;
export function isSingleSeat(state: string | null | undefined): boolean { return state != null && SINGLE_SEAT_POSTALS.has(state); }
export function canonicalDistrict(state: string | null | undefined, district: string | null | undefined): string | null { if (!district) return district ?? null; if (isSingleSeat(state)) return "00"; return district; }
export function canonicalRaceId(raceId: string): string { const match = HOUSE_RACE_ID.exec(raceId); if (!match) return raceId; const district = canonicalDistrict(match[2], match[3]); return `${match[1]}-house-${match[2]}-${district}`; }

function raceIdAliases(raceId: string): string[] { const canonical = canonicalRaceId(raceId); const match = HOUSE_RACE_ID.exec(canonical); if (!match || !isSingleSeat(match[2]) || match[3] !== "00") return [canonical]; const legacy = `${match[1]}-house-${match[2]}-01`;
  return canonical === legacy ? [canonical] : [canonical, legacy]; }
function isBogusAtLargeDistrict(state: string | null | undefined, district: string | null | undefined): boolean { return districtCode(district) === "00" && !isSingleSeat(state); }
function isBogusAtLargeRaceId(raceId: string): boolean { const match = HOUSE_RACE_ID.exec(raceId); if (!match?.[2] || !match[3]) return false; return isBogusAtLargeDistrict(match[2], match[3]); }

export function isBogusAtLargeContest(race: { raceId?: string | null; office?: string | null; state?: string | null; district?: string | null; }): boolean { if (race.office != null && race.office !== "house") return false; if (race.raceId && isBogusAtLargeRaceId(race.raceId)) return true;
  return isBogusAtLargeDistrict(race.state, race.district); }
function districtCode(district: string | null | undefined): string | null { if (!district) return null; const trimmed = district.trim(); if (!/^\d{1,2}$/.test(trimmed)) return null; return trimmed.padStart(2, "0"); }
export function houseContestTitle(state: string, district: string): string { return `U.S. House, ${houseContestJurisdiction(state, district)}`; }
export function houseContestJurisdiction(state: string, district: string): string { const name = stateName(state); if (district === "00" && isSingleSeat(state)) return `${name} at-large`; if (district === "00") return name; return `${name} District ${Number(district)}`; }

export function contestFields(state: string, district: string | null) { const office = district === null ? "senate" : "house"; const jurisdiction = district === null ? stateName(state) : houseContestJurisdiction(state, district);
  const title = `U.S. ${district === null ? "Senate" : "House"}, ${jurisdiction}`; return { office, state, district, title, jurisdiction } as const; }
export function isPresidentialElectionYear(year: number): boolean { return year % 4 === 0; }
export function isMidtermCycle(year: number): boolean { return year % 2 === 0 && !isPresidentialElectionYear(year); }
type BallotRole = "presidential-general" | "out-of-cycle-presidential-filing" | "federal-contest"; type ContestAnnotation = { ballotRole: BallotRole; ballotNote: string | null; };
type CycleCalendar = { cycle: number; presidentialGeneralElection: boolean; midterm: boolean; onBallot: Array<"president" | "senate" | "house">; note: string | null; };

export function cycleCalendar(cycle: number): CycleCalendar { const presidentialGeneralElection = isPresidentialElectionYear(cycle);
  return { cycle, presidentialGeneralElection, midterm: isMidtermCycle(cycle), onBallot: presidentialGeneralElection ? ["president", "senate", "house"] : ["senate", "house"], note: presidentialContestNote(cycle) }; }

export function contestAnnotation(race: Pick<Race, "office" | "cycle">): ContestAnnotation { if (race.office !== "president") { return { ballotRole: "federal-contest", ballotNote: null }; }
  if (race.cycle != null && isPresidentialElectionYear(race.cycle)) { return { ballotRole: "presidential-general", ballotNote: null }; } const cycle = race.cycle;
  return { ballotRole: "out-of-cycle-presidential-filing", ballotNote: cycle == null ? "This stored presidential race has no election year. It is not a general-election contest." : presidentialContestNote(cycle) }; }
export function upcomingRaceRank(race: Pick<Race, "office" | "cycle">): number { if (race.office === "president") { if (race.cycle != null && isPresidentialElectionYear(race.cycle)) return 0; return 3; } if (race.office === "senate") return 1; return 2; }

function presidentialContestNote(cycle: number): string | null { if (isPresidentialElectionYear(cycle)) return null;
  if (isMidtermCycle(cycle)) { return `${cycle} is a midterm year. There is no presidential general election. A stored presidential Form 2 for this cycle is an early or out-of-cycle filing, not the general election.`; }
  return `${cycle} is not a presidential election year. A stored presidential Form 2 for this cycle is an early, odd-year, or out-of-cycle filing, not the general election.`; }
type CandidateSignal = Pick<Race, "empty"> & { hasCandidates?: boolean; candidates?: readonly unknown[] | null; };
export function raceHasCandidates(race: CandidateSignal | null | undefined): boolean { if (!race) return false; if (race.hasCandidates === false) return false; if (race.empty === true) return false; if (Array.isArray(race.candidates) && race.candidates.length === 0) return false; return true; }
export function signalRace<T extends Race>(race: T): T { if (raceHasCandidates(race)) return { ...race, hasCandidates: true }; return { ...race, empty: true, hasCandidates: false }; }
const PLACEHOLDER = /^(?:n\/a|n\.a\.)$/i; const INITIALS = /^(?:[A-Za-z]\.){1,4}$/; const ROMAN = /^(?:II|III|IV|VI|VII|VIII|IX|XI|XII)$/i; const SUFFIX: Record<string, string> = { JR: "Jr.", SR: "Sr." }; const PARTICLES = new Set(["van", "von", "de", "da", "di", "del", "della", "la", "le", "du"]);
export function isPlaceholderName(value: string | null | undefined): boolean { const text = value?.trim() ?? ""; if (!text) return false; const tokens = text.split(/\s+/).filter((token) => token.length > 0); return tokens.length > 0 && tokens.every((token) => isPlaceholderToken(token)); }

export function normalizePersonName(value: string | null | undefined): string | null { const text = value?.trim() ?? ""; if (!text) return null;
  const tokens = text.split(/\s+/).flatMap((token, index, all) => { const normalized = normalizeToken(token, index, all.length); return normalized ? [normalized] : []; }); if (tokens.length === 0) return null; return tokens.join(" "); }
export function normalizeFiledName(value: string | null | undefined): string | null { return normalizePersonName(value); }
function isPlaceholderToken(token: string): boolean { const core = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ""); return PLACEHOLDER.test(core); }

function normalizeToken(token: string, index: number, count: number): string | null { const match = /^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/.exec(token); if (!match) return null; const [, lead, core, trail] = match; if (!core) return null; if (PLACEHOLDER.test(core)) return null;
  if (core.includes("-")) { const parts = core.split("-").flatMap((part) => { const normalized = normalizeCore(part, index, count); return normalized ? [normalized] : []; }); if (parts.length === 0) return null; return `${lead}${parts.join("-")}${trail}`; }
  const normalized = normalizeCore(core, index, count); if (!normalized) return null; return `${lead}${normalized}${trail}`; }

function normalizeCore(core: string, index: number, count: number): string | null { if (!core || PLACEHOLDER.test(core)) return null; if (INITIALS.test(core)) return core.toUpperCase(); if (hasMixedCase(core)) return core;
  if (core.includes("'")) { const parts = core.split("'").map((part) => normalizeCore(part, index, count) ?? ""); const joined = parts.join("'").replace(/^'+|'+$/g, ""); return joined.length > 0 ? joined : null; } const letters = core.replace(/[^A-Za-z]/g, "");
  if (ROMAN.test(letters) && letters.length === core.length) return letters.toUpperCase(); const suffix = SUFFIX[letters.toUpperCase()]; if (suffix && (core.endsWith(".") || letters.length === core.length)) return suffix; const lower = core.toLowerCase();
  if (index > 0 && index < count - 1 && PARTICLES.has(lower)) return lower; if (letters.length > 0 && letters.length <= 2 && letters.toUpperCase() === letters) { return core.toUpperCase(); } if (/^mc[a-z].+/i.test(lower) && lower.length > 3) { return `Mc${lower.charAt(2).toUpperCase()}${lower.slice(3)}`; }
  return titleCase(lower); }
function hasMixedCase(value: string): boolean { return /[A-Z]/.test(value) && /[a-z]/.test(value); }
function titleCase(lower: string): string { if (!lower) return lower; return lower.charAt(0).toUpperCase() + lower.slice(1); }
function samePersonKey(candidate: Pick<Candidate, "raceId" | "displayName">): string | null { const tokens = personTokens(candidate.displayName); if (!tokens) return null; return `${candidate.raceId}|${tokens}`; }
export function presidentialPersonKey(candidate: Pick<Candidate, "office" | "raceId" | "displayName">): string | null { if (candidate.office !== "president") return null; return samePersonKey(candidate); }
type CollapsedCandidate = Candidate & { alternateFilings: Candidate[]; };

function collapseSamePerson(candidates: readonly Candidate[]): CollapsedCandidate[] { const groups = new Map<string, Candidate[]>(); const passthrough: CollapsedCandidate[] = [];
  for (const candidate of candidates) { const key = samePersonKey(candidate); if (!key) { passthrough.push({ ...candidate, alternateFilings: [] }); continue; } const group = groups.get(key); if (group) group.push(candidate); else groups.set(key, [candidate]); } const kept = [...passthrough];
  for (const group of groups.values()) { const keeper = pickKeeper(group); const alternateFilings = group.filter((candidate) => candidate.candidateId !== keeper.candidateId).sort((a, b) => a.candidateId.localeCompare(b.candidateId)); kept.push({ ...keeper, alternateFilings }); } return kept; }
type SamePersonDuplicatePlan = { raceId: string; personKey: string; keep: string; drop: string[]; }; type PresidentialDuplicatePlan = SamePersonDuplicatePlan;

function planSamePersonDuplicates(candidates: readonly Candidate[]): SamePersonDuplicatePlan[] { const groups = new Map<string, Candidate[]>();
  for (const candidate of candidates) { const key = samePersonKey(candidate); if (!key) continue; const group = groups.get(key); if (group) group.push(candidate); else groups.set(key, [candidate]); } const plans: SamePersonDuplicatePlan[] = []; for (const [personKey, group] of groups) {
    if (group.length < 2) continue; const keeper = pickKeeper(group); plans.push({ raceId: keeper.raceId, personKey, keep: keeper.candidateId, drop: group.filter((candidate) => candidate.candidateId !== keeper.candidateId).map((candidate) => candidate.candidateId).sort((a, b) => a.localeCompare(b)) }); }
  plans.sort((a, b) => a.personKey.localeCompare(b.personKey)); return plans; }
export function planPresidentialDuplicates(candidates: readonly Candidate[]): PresidentialDuplicatePlan[] { return planSamePersonDuplicates(candidates.filter((candidate) => candidate.office === "president")); }

function multiFilingNote(keeper: Candidate, alternates: readonly Candidate[]): string | null { if (alternates.length === 0) return null; const byParty = new Map<string, string[]>();
  for (const row of [keeper, ...alternates]) { const label = partyLabel(partyCode(row.partyAffiliation), row.partyLabel); const id = row.fecCandidateId?.trim() || row.candidateId; const list = byParty.get(label) ?? []; if (!list.includes(id)) list.push(id); byParty.set(label, list); }
  const parts = [...byParty.entries()].map(([label, ids]) => `${label} (${ids.join(", ")})`); if (byParty.size > 1) { return `Parties filed under multiple FEC ids: ${parts.join("; ")}.`; } return `Filed under multiple FEC ids: ${parts.join("; ")}.`; }
function pickKeeper(group: readonly Candidate[]): Candidate { return [...group].sort((a, b) => { const byLoad = (b.sourceLoadedAt ?? "").localeCompare(a.sourceLoadedAt ?? ""); if (byLoad !== 0) return byLoad; return a.candidateId.localeCompare(b.candidateId); })[0] as Candidate; }
function personMatchKey(displayName: string): string | null { return personTokens(displayName); }

function personTokens(displayName: string): string | null { const name = normalizePersonName(displayName); if (!name) return null; const tokens = name.toLowerCase().split(/\s+/).map((token) => token.replace(/[^a-z]/g, "")).filter((token) => token.length >= 2);
  if (tokens.length < 2) return null; return tokens.join(" "); }
type ConsolidationResult = { dryRun: boolean; plans: PresidentialDuplicatePlan[]; copiedFilings: number; };

export async function consolidateSamePersonDuplicates(repo: VoterRepository, cycles: readonly number[], options: { apply: boolean; office?: FederalOffice | "all" }): Promise<ConsolidationResult> { const office = options.office ?? "all"; const plans: SamePersonDuplicatePlan[] = [];
  for (const cycle of cycles) { const races = await repo.listRacesByCycle(cycle); for (const race of races) { if (office !== "all" && race.office !== office) continue; const candidates = await repo.listCandidatesForRace(race.raceId); plans.push(...planSamePersonDuplicates(candidates)); } }
  if (!options.apply) return { dryRun: true, plans, copiedFilings: 0 }; const copiedFilings = await applyPlans(repo, plans); return { dryRun: false, plans, copiedFilings }; }

export async function consolidatePresidentialDuplicates(repo: VoterRepository, cycles: readonly number[], options: { apply: boolean }): Promise<ConsolidationResult> { const plans: PresidentialDuplicatePlan[] = [];
  for (const cycle of cycles) { const races = await repo.listRacesByCycle(cycle); for (const race of races) { if (race.office !== "president") continue; const candidates = await repo.listCandidatesForRace(race.raceId); plans.push(...planPresidentialDuplicates(candidates)); } }
  if (!options.apply) return { dryRun: true, plans, copiedFilings: 0 }; const copiedFilings = await applyPlans(repo, plans); return { dryRun: false, plans, copiedFilings }; }

async function applyPlans(repo: VoterRepository, plans: readonly SamePersonDuplicatePlan[]): Promise<number> { let copiedFilings = 0;
  for (const plan of plans) { for (const drop of plan.drop) { const filings = await repo.listFilingsForCandidate(drop); for (const filing of filings) { await repo.upsertFiling({ ...filing, candidateId: plan.keep }); copiedFilings += 1; } await repo.markCandidateSuperseded(drop, plan.keep); } }
  return copiedFilings; }
const MIN_CYCLE = 1980; const MAX_CYCLE = 2100;
export function parseCycle(value: string): number | null { const parsed = Number(value.trim()); if (!Number.isInteger(parsed) || parsed < MIN_CYCLE || parsed > MAX_CYCLE) { return null; } return parsed; }
export function defaultCycles(now: Date = new Date()): number[] { const year = now.getUTCFullYear(); const start = Math.max(MIN_CYCLE, year - 1); const end = Math.min(MAX_CYCLE, year + 6); const cycles: number[] = []; for (let cycle = start; cycle <= end; cycle += 1) { cycles.push(cycle); } return cycles; }

export function cyclesFromEnv(env: Record<string, string | undefined> = process.env, now: Date = new Date()): number[] { const raw = envText(env.CANDATE_CYCLES); if (!raw) return defaultCycles(now);
  const cycles = new Set<number>(); for (const part of raw.split(",")) { const parsed = parseCycle(part); if (parsed == null) continue; cycles.add(parsed); } return [...cycles].sort((a, b) => a - b); }

export function resolveCycle(cycles: readonly number[], requested: string | undefined, now: Date = new Date()): number | null { if (cycles.length === 0) return null; const sorted = [...cycles].sort((a, b) => a - b); const parsed = requested == null ? null : parseCycle(requested);
  if (parsed != null && sorted.includes(parsed)) return parsed; const current = now.getUTCFullYear(); if (sorted.includes(current)) return current; return sorted.reduce((best, year) => Math.abs(year - current) < Math.abs(best - current) ? year : best); }

export function formatCycleList(cycles: readonly number[]): string { if (cycles.length === 0) return "none"; const sorted = [...cycles].sort((a, b) => a - b); if (sorted.length === 1) return String(sorted[0]);
  const contiguous = sorted.every((year, index) => index === 0 || year === (sorted[index - 1] ?? year) + 1); if (contiguous) return `${sorted[0]}–${sorted[sorted.length - 1]}`; return sorted.join(", "); }
function cycleFromRaceId(raceId: string): number | null { const match = /^(\d{4})-/.exec(raceId.trim()); if (!match?.[1]) return null; return parseCycle(match[1]); }
export function raceMatchesCycle(race: Pick<Race, "raceId" | "cycle">, cycle: number): boolean { if (race.cycle != null && race.cycle !== cycle) return false; const fromId = cycleFromRaceId(race.raceId); if (fromId != null && fromId !== cycle) return false; return true; }
export function regularSenateClass(cycle: number): 1 | 2 | 3 | null { if (parseCycle(String(cycle)) == null) return null; if (cycle % 6 === 2) return 1; if (cycle % 6 === 4) return 2; if (cycle % 6 === 0) return 3; return null; }

const CLASS_STATES: Record<1 | 2 | 3, readonly string[]> = { 1: [ "AZ", "CA", "CT", "DE", "FL", "HI", "IN", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NJ", "NM", "NY", "ND", "OH", "PA", "RI", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", ], 2: [
    "AL", "AK", "AR", "CO", "DE", "GA", "ID", "IL", "IA", "KS", "KY", "LA", "ME", "MA", "MI", "MN", "MS", "MT", "NE", "NH", "NJ", "NM", "NC", "OK", "OR", "RI", "SC", "SD", "TN", "TX", "VA", "WV", "WY", ], 3: [ "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "FL", "GA", "HI",
    "ID", "IL", "IN", "IA", "KS", "KY", "LA", "MD", "MO", "NV", "NH", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "SC", "SD", "UT", "VT", "WA", "WI", ] };
const CLASS_SETS: Record<1 | 2 | 3, ReadonlySet<string>> = { 1: new Set(CLASS_STATES[1]), 2: new Set(CLASS_STATES[2]), 3: new Set(CLASS_STATES[3]) };
export function statesInSenateClass(senateClass: 1 | 2 | 3): readonly string[] { return CLASS_STATES[senateClass]; }
export function senateSeatUp(state: string, cycle: number): boolean { const senateClass = regularSenateClass(cycle); if (senateClass == null) return false; return CLASS_SETS[senateClass].has(state); }
type PersonFiling = { fecId: string | null; office: FederalOffice; state: string | null; district: string | null; raceId: string; writeIn: boolean; candidateId: string; }; const WRITE_IN_CODE = new Set(["W", "WRI"]);
function isWriteInParty(code: string | null | undefined, label?: string | null): boolean { const normalized = (code ?? "").trim().toUpperCase(); if (WRITE_IN_CODE.has(normalized)) return true; return /^write[-\s]?in$/i.test((label ?? "").trim()); }

function contestPlace(raceId: string, office: FederalOffice): { cycle: number | null; state: string | null; district: string | null; office: FederalOffice } { const cycleMatch = /^(\d{4})-/.exec(raceId); const cycle = cycleMatch ? Number(cycleMatch[1]) : null;
  const senate = /^\d{4}-senate-([A-Z]{2})$/.exec(raceId); if (senate?.[1]) return { cycle, state: senate[1], district: null, office: "senate" }; const house = /^\d{4}-house-([A-Z]{2})-(\d{2})$/.exec(raceId);
  if (house?.[1] && house[2]) { return { cycle, state: house[1], district: house[2], office: "house" }; } return { cycle, state: null, district: null, office }; }
type AlternateLike = { candidateId: string; fecCandidateId: string | null; partyCode: string | null; partyLabel: string; };
export type PersonRow = { candidateId: string; displayName: string; fecCandidateId: string | null; partyCode: string | null; partyLabel: string; raceId: string; office: FederalOffice; alternateFilings?: readonly AlternateLike[]; filings?: readonly PersonFiling[]; writeIn?: boolean; multiFiling?: boolean; };

function personFilingsForRow(row: PersonRow): PersonFiling[] { const place = contestPlace(row.raceId, row.office);
  const rows: Array<AlternateLike & { raceId: string }> = [ { candidateId: row.candidateId, fecCandidateId: row.fecCandidateId, partyCode: row.partyCode, partyLabel: row.partyLabel, raceId: row.raceId }, ...(row.alternateFilings ?? []).map((alternate) => ({ ...alternate, raceId: row.raceId })), ];
  return dedupeFilings(rows.map((item) => ({ fecId: item.fecCandidateId, office: place.office, state: place.state, district: place.district, raceId: item.raceId, writeIn: isWriteInParty(item.partyCode, item.partyLabel), candidateId: item.candidateId }))); }

export function linkPersonFilings<T extends PersonRow>(rows: readonly T[]): T[] { const prepared = rows.map((row) => { const place = contestPlace(row.raceId, row.office); const name = personMatchKey(row.displayName); const key = name ? `${place.cycle ?? ""}|${place.state ?? ""}|${name}` : null;
    const filings = row.filings && row.filings.length > 0 ? [...row.filings] : personFilingsForRow(row); return { row, key, filings }; }); const groups = new Map<string, PersonFiling[]>();
  for (const item of prepared) { if (!item.key) continue; const list = groups.get(item.key) ?? []; list.push(...item.filings); groups.set(item.key, list); } return prepared.map((item) => { const filings = dedupeFilings(item.key ? (groups.get(item.key) ?? item.filings) : item.filings);
    const writeIn = filings.some((filing) => filing.writeIn) || isWriteInParty(item.row.partyCode, item.row.partyLabel); return { ...item.row, filings, writeIn, multiFiling: filings.length > 1 }; }); }

function dedupeFilings(filings: readonly PersonFiling[]): PersonFiling[] { const seen = new Set<string>(); const unique: PersonFiling[] = [];
  for (const filing of filings) { const key = `${filing.raceId}|${filing.candidateId}|${filing.fecId ?? ""}`; if (seen.has(key)) continue; seen.add(key); unique.push(filing); } return unique.sort((a, b) => a.raceId.localeCompare(b.raceId) || (a.fecId ?? "").localeCompare(b.fecId ?? "")); }
const HOUSE_ID = /^(\d{4})-house-([A-Z]{2})-(\d{2})$/; const SENATE_ID = /^(\d{4})-senate-([A-Z]{2})$/; export type ExpectedRaceFilter = { state?: string | null; office?: FederalOffice | null; };

export function appendExpectedRaces(races: readonly Race[], cycles: readonly number[], filter: ExpectedRaceFilter = {}): Race[] { const byId = new Map<string, Race>(); for (const race of races) { const raceId = canonicalRaceId(race.raceId); if (!listedHouseId(raceId)) continue;
    const current = byId.get(raceId); if (!current || (current.empty === true && race.empty !== true)) byId.set(raceId, race); } function add(cycle: number, state: string, district: string | null) { const raceId = buildRaceId({ cycle, state, district, office: district === null ? "senate" : "house" });
    if (!byId.has(raceId)) byId.set(raceId, contestStub(cycle, state, district)); } const office = filter.office ?? null; if (office !== "president") { const states = filter.state ? [filter.state] : Object.keys(HOUSE_SEATS).sort(); for (const cycle of cycles) { if (!onHouseBallot(cycle)) continue;
      for (const state of states) { if (HOUSE_SEATS[state] == null) continue; if (office == null || office === "house") { for (const district of houseDistrictCodes(state)) add(cycle, state, district); } if ((office == null || office === "senate") && senateSeatUp(state, cycle)) add(cycle, state, null); } } }
  return [...byId.values()].sort((a, b) => a.raceId.localeCompare(b.raceId)); }

export function expectedRaceById(raceId: string): Race | null { const canonical = canonicalRaceId(raceId); const house = HOUSE_ID.exec(canonical); if (house) { const [, year, state, district] = house; if (!onHouseBallot(Number(year)) || !houseDistrictCodes(state).includes(district)) return null;
    return contestStub(Number(year), state, district); } const senate = SENATE_ID.exec(canonical); if (!senate) return null; const [, year, state] = senate; const cycle = Number(year); const specialElection = state === "OH" && cycle === 2026;
  return specialElection || senateSeatUp(state, cycle) ? contestStub(cycle, state) : null; }
function listedHouseId(raceId: string): boolean { const house = HOUSE_ID.exec(raceId); if (!house?.[2] || !house[3]) return true; return isListedHouseDistrict(house[2], house[3]); }
function onHouseBallot(cycle: number): boolean { return parseCycle(String(cycle)) != null && cycle % 2 === 0; }
function contestStub(cycle: number, state: string, district: string | null = null): Race { const contest = { cycle, ...contestFields(state, district) }; return { raceId: buildRaceId(contest), ...contest, sourceUrl: fecContestSearchUrl(contest), updatedAt: null, empty: true }; }
type AlternateFiling = { candidateId: string; fecCandidateId: string | null; partyAffiliation: string | null; partyCode: string | null; partyLabel: string; sourceUrl: string | null; };
export type PublicCandidate = Candidate & { partyCode: string | null; partyLabel: string; alternateFilings: AlternateFiling[]; multiFilingNote: string | null; filings: PersonFiling[]; writeIn: boolean; multiFiling: boolean; };
type RaceLookup = { getRace(raceId: string): Promise<Race | null>; listCandidatesForRace(raceId: string): Promise<Candidate[]>; };

export function cleanCandidate(candidate: Candidate): Candidate | null { const displayName = normalizePersonName(candidate.displayName) ?? normalizePersonName(candidate.nameAsFiled); if (!displayName) return null;
  return { ...candidate, displayName, nameAsFiled: normalizeFiledName(candidate.nameAsFiled), partyAffiliation: partyCode(candidate.partyAffiliation), raceId: canonicalRaceId(candidate.raceId) }; }

export function presentCandidate(candidate: Candidate, alternates: readonly Candidate[] = alternateRows(candidate)): PublicCandidate | null { const cleaned = cleanCandidate(candidate); if (!cleaned) return null; const code = partyCode(cleaned.partyAffiliation);
  const label = partyLabel(code, cleaned.partyLabel); const cleanedAlternates = alternates.map(cleanCandidate).filter(row => row !== null); const alternateFilings = cleanedAlternates.map(toAlternate); const filings = personFilingsForRow({ ...cleaned, partyCode: code, partyLabel: label, alternateFilings });
  return { ...cleaned, partyAffiliation: code, partyCode: code, partyLabel: label, alternateFilings, multiFilingNote: multiFilingNote(cleaned, cleanedAlternates), filings, writeIn: filings.some((filing) => filing.writeIn), multiFiling: filings.length > 1 }; }

function presentRace(race: Race): Race { if (race.office !== "house" || !race.state || !race.district) { const raceId = canonicalRaceId(race.raceId); return raceId === race.raceId ? race : { ...race, raceId }; } const district = canonicalDistrict(race.state, race.district) ?? race.district;
  const raceId = canonicalRaceId(race.raceId); if (district === race.district && raceId === race.raceId) return race;
  return { ...race, raceId, district, title: houseContestTitle(race.state, district), jurisdiction: houseContestJurisdiction(race.state, district), sourceUrl: rewriteDistrictParam(race.sourceUrl, district) }; }

export function visibleRaces(races: readonly Race[]): Race[] { const best = new Map<string, { presented: Race; original: Race }>();
  for (const race of races) { const presented = presentRace(race); const current = best.get(presented.raceId); if (!current || preferRace(race, current.original)) { best.set(presented.raceId, { presented, original: race }); } }
  return [...best.values()].map((item) => item.presented).filter((race) => listedContest(race)).sort((a, b) => a.raceId.localeCompare(b.raceId)); }

export async function loadVisibleRace(repo: Pick<RaceLookup, "getRace">, raceId: string): Promise<Race | null> { const ids = [...new Set([raceId, ...raceIdAliases(raceId)])]; const rows: Race[] = []; for (const id of ids) { const row = await repo.getRace(id); if (row) rows.push(row); }
  if (rows.length === 0) return expectedRaceById(raceId); const preferred = rows.find((row) => row.district === "00") ?? rows.find((row) => row.raceId === canonicalRaceId(row.raceId)) ?? rows[0]; if (!preferred) return null; const presented = presentRace(preferred);
  return listedContest(presented) ? presented : null; }

export async function loadVisibleCandidates(repo: Pick<RaceLookup, "listCandidatesForRace">, raceId: string): Promise<Candidate[]> { const ids = raceIdAliases(canonicalRaceId(raceId)); const groups = await Promise.all(ids.map((id) => repo.listCandidatesForRace(id)));
  const cleaned = groups.flat().map(cleanCandidate).filter(row => row !== null); return sortCandidates(collapseSamePerson(cleaned)); }
export async function loadPublicCandidates(repo: Pick<RaceLookup, "listCandidatesForRace">, raceId: string): Promise<PublicCandidate[]> { const candidates = await loadVisibleCandidates(repo, raceId); return candidates.map(row => presentCandidate(row)).filter(row => row !== null); }
function listedContest(race: Race): boolean { if (race.office !== "house") return true; return isListedHouseDistrict(race.state, race.district); }

function preferRace(next: Race, current: Race): boolean { const nextFiled = raceHasCandidates(next); const currentFiled = raceHasCandidates(current); if (nextFiled !== currentFiled) return nextFiled; const nextAtLarge = next.district === "00"; const currentAtLarge = current.district === "00";
  if (nextAtLarge !== currentAtLarge) return nextAtLarge; return (next.updatedAt ?? "") > (current.updatedAt ?? ""); }
export function sortCandidates<T extends Candidate>(candidates: readonly T[]): T[] { return [...candidates].sort((a, b) => { const byName = a.displayName.localeCompare(b.displayName, "en"); if (byName !== 0) return byName; return a.candidateId.localeCompare(b.candidateId); }); }
function alternateRows(candidate: Candidate): Candidate[] { const extra = (candidate as CollapsedCandidate).alternateFilings; if (!Array.isArray(extra)) return []; return extra.filter((row) => row && typeof row.candidateId === "string" && typeof row.displayName === "string"); }

function toAlternate(candidate: Candidate): AlternateFiling { const code = partyCode(candidate.partyAffiliation); return { candidateId: candidate.candidateId, fecCandidateId: candidate.fecCandidateId, partyAffiliation: code, partyCode: code, partyLabel: partyLabel(code, candidate.partyLabel),
    sourceUrl: candidate.sourceUrl }; }
function rewriteDistrictParam(sourceUrl: string | null, district: string): string | null { if (!sourceUrl) return null; try { const url = new URL(sourceUrl); if (url.searchParams.has("district")) url.searchParams.set("district", district); return url.toString(); } catch { return sourceUrl; } }
export const FORM2_SCOPE = "fec-efile-form2" as const; export const FORM2_SCOPE_NOTE = "Counts are FEC Form 2 electronic filings stored so far, not a full ballot or a certified candidate list."; export const filingScope = { scope: FORM2_SCOPE, filingsSoFarOnly: true, scopeNote: FORM2_SCOPE_NOTE } as const;
export type HouseCoverageRow = { cycle: number; state: string | null; districtsWithFilings: number; districtsTotal: number; };

export function houseCoverageForRaces(races: readonly Race[], cycles: readonly number[], state: string | null): HouseCoverageRow[] { const visible = visibleRaces(races); const rows: HouseCoverageRow[] = []; for (const cycle of cycles) {
    const house = visible.filter((race) => race.office === "house" && raceMatchesCycle(race, cycle) && race.state && raceHasCandidates(race) && !isBogusAtLargeContest(race));
    if (state) { rows.push({ cycle, state, districtsWithFilings: house.filter((race) => race.state === state).length, districtsTotal: HOUSE_SEATS[state] ?? 0 }); continue; } const byState = new Map<string, number>();
    for (const race of house) { if (!race.state || HOUSE_SEATS[race.state] == null) continue; byState.set(race.state, (byState.get(race.state) ?? 0) + 1); } let filed = 0; for (const count of byState.values()) filed += count;
    rows.push({ cycle, state: null, districtsWithFilings: filed, districtsTotal: HOUSE_SEATS_TOTAL }); for (const postal of [...byState.keys()].sort()) { rows.push({ cycle, state: postal, districtsWithFilings: byState.get(postal) ?? 0, districtsTotal: HOUSE_SEATS[postal] ?? 0 }); } } return rows; }
type RaceReader = { listRacesByCycle(cycle: number): Promise<Race[]>; listCandidatesForRace(raceId: string): Promise<import("../types").Candidate[]>; };

export async function withCrossContestFilings(repo: RaceReader, candidates: PublicCandidate[], race: Race): Promise<PublicCandidate[]> { if (race.cycle == null || !race.state) return candidates; if (!candidates.some((row) => row.writeIn || row.filings.some((filing) => filing.writeIn))) { return candidates; }
  const cycle = race.cycle; const siblings = (await repo.listRacesByCycle(cycle)).filter((item) => item.state === race.state && item.raceId !== race.raceId && raceMatchesCycle(item, cycle)); const extra = (await Promise.all(siblings.map((item) => loadPublicCandidates(repo, item.raceId)))).flat();
  const linked = linkPersonFilings([...candidates, ...extra]); const byId = new Map(linked.map((row) => [row.candidateId, row])); return candidates.map((row) => byId.get(row.candidateId) ?? row); }
export async function raceCandidates(repo: RaceReader, race: Race, scoped = false) { const candidates = await loadPublicCandidates(repo, race.raceId); return scoped ? candidates : withCrossContestFilings(repo, candidates, race); }

export function collapseIdenticalFilings(filings: readonly Filing[]): Filing[] { const ordered = [...filings].sort(byNewest); const seen = new Set<string>(); const unique: Filing[] = []; for (const filing of ordered) { const key = duplicateKey(filing); if (seen.has(key)) continue;
    seen.add(key); unique.push(filing); } return unique; }
function byNewest(a: Filing, b: Filing): number { const byLoad = (b.fecLoadTimestamp ?? "").localeCompare(a.fecLoadTimestamp ?? ""); if (byLoad !== 0) return byLoad; return b.filingId.localeCompare(a.filingId); }
function duplicateKey(filing: Filing): string { const image = filing.imageNumber?.trim() ?? ""; if (image) return `${filing.candidateId}|image|${image}`; return [ filing.candidateId, filing.raceId, filing.formType, filing.fecLoadTimestamp ?? "", filing.filedAt ?? "", filing.sourceUrl ?? "", ].join("|"); }
export const TABLE_KEYS = { partition: "pk", sort: "sk" } as const; export const GSI1 = { name: "gsi1", partition: "gsi1pk", sort: "gsi1sk" } as const; export const ENTITY_META_SK = "META"; export const FILING_SK_PREFIX = "FILING#"; export const INGEST_PK = "INGEST#F2"; export const INGEST_SK = "WATERMARK";
export const TOTALS_INGEST_PK = "INGEST#FEC_TOTALS"; export const CORRECTION_PK_PREFIX = "CORRECTION#"; export const CORRECTIONS_GSI_PK = "CORRECTIONS";
export function correctionGsiSk(createdAt: string, correctionId: string): string { return `${createdAt}#${correctionId}`; }
export function racePk(raceId: string): string { return `RACE#${raceId}`; }
export function candidatePk(candidateId: string): string { return `CAND#${candidateId}`; }
function filingSk(filingId: string): string { return `${FILING_SK_PREFIX}${filingId}`; }
export function cycleGsiPk(cycle: number): string { return `CYCLE#${cycle}`; }
export function raceGsiSk(input: { office: FederalOffice; state: string | null; district: string | null; raceId: string; }): string { const state = input.state ?? "US"; const district = input.district ?? "00"; return `${input.office}#${state}#${district}#${input.raceId}`; }
export function candidateGsiSk(candidateId: string): string { return `CAND#${candidateId}`; }
export const entityKeys = { race: (id: string) => ({ pk: racePk(id), sk: ENTITY_META_SK } as const), candidate: (id: string) => ({ pk: candidatePk(id), sk: ENTITY_META_SK } as const), filing: (candidateId: string, filingId: string) => ({ pk: candidatePk(candidateId), sk: filingSk(filingId) }), };
export const OFFICE_ORDER: readonly FederalOffice[] = ["president", "senate", "house"];
export function racesByOffice(races: readonly Race[]): Array<{ office: FederalOffice; races: Race[] }> { return groupOffices(OFFICE_ORDER, races); }
function groupOffices(order: readonly FederalOffice[], races: readonly Race[]): Array<{ office: FederalOffice; races: Race[] }> { return order .map((office) => ({ office, races: races.filter((race) => race.office === office) })).filter((group) => group.races.length > 0); }
