import { delay, retry, envText, errorSuffix, fetchJson, HttpError, text as clean } from "@/lib/core/index";
import { GSI1, canonicalDistrict, contestFields, isListedHouseDistrict, isPlaceholderName, normalizeFiledName, normalizePersonName, isPostalState } from "../data/model";
import { type Candidate, type FederalOffice, type Filing, type Race } from "../types";

export type FecForm2Filing = { candidate_id?: string | null; candidate_first_name?: string | null; candidate_middle_name?: string | null; candidate_last_name?: string | null; candidate_name?: string | null; candidate_office?: string | null;
  candidate_party?: string | null; candidate_district?: string | null; election_state?: string | null; election_year?: string | number | null; file_number?: number | string | null; image_number?: string | null; load_timestamp?: string | null; pdf_url?: string | null; };
type FecForm2Page = { api_version?: string; pagination?: { count?: number; page?: number; pages?: number; per_page?: number; is_count_exact?: boolean; }; results?: FecForm2Filing[]; };
type FecForm2Query = { minLoadTimestamp?: string | null; page?: number; perPage?: number; offices?: ReadonlyArray<"H" | "S" | "P">; }; const FEC_API_BASE_URL = "https://api.open.fec.gov/v1"; const FORM2_PATH = "/efile/form2/"; const MAX_PAGES_SAFETY = 500;
const MAX_ATTEMPTS = 5; const MAX_BACKOFF_MS = 120_000;

export class FecApiError extends HttpError { readonly retryable: boolean; readonly retryAfterMs: number | null;
  constructor(message: string, status: number, retryable: boolean, retryAfterMs: number | null = null) { super(status, message); this.name = "FecApiError"; this.retryable = retryable; this.retryAfterMs = retryAfterMs; } }
type FecClientOptions = { apiKey: string; baseUrl?: string; minDelayMs?: number; hourlyLimit?: number; fetch?: typeof fetch; sleep?: (ms: number) => Promise<void>; now?: () => number; random?: () => number; };
export type FetchedForm2Page = { page: number; pages: number; perPage: number; results: FecForm2Filing[]; };

export class FecClient { private readonly apiKey: string; private readonly baseUrl: string; private readonly minDelayMs: number; private readonly hourlyLimit: number | null; private readonly paceMs: number; private readonly fetchImpl: typeof fetch;
  private readonly sleepImpl: (ms: number) => Promise<void>; private readonly now: () => number; private readonly random: () => number; private windowStarted: number | null = null; private callsInWindow = 0; private lastCallAt: number | null = null;
  constructor(options: FecClientOptions) { const apiKey = options.apiKey.trim(); if (!apiKey) {
      throw new FecApiError("Set FEC_API_KEY. OpenFEC requires an api.data.gov key. DEMO_KEY is the public demo key and shares a very small hourly limit. A free key is at https://api.data.gov/signup/.", 0, false); } this.apiKey = apiKey;
    this.baseUrl = (options.baseUrl ?? FEC_API_BASE_URL).replace(/\/+$/, ""); this.minDelayMs = options.minDelayMs ?? 250; this.hourlyLimit = options.hourlyLimit ?? null;
    this.paceMs = this.hourlyLimit ? Math.max(this.minDelayMs, Math.ceil(3_600_000 / this.hourlyLimit)) : 0; this.fetchImpl = options.fetch ?? fetch; this.sleepImpl = options.sleep ?? delay; this.now = options.now ?? Date.now; this.random = options.random ?? Math.random; }
  async *iterateForm2(query: FecForm2Query & { maxPages?: number } = {}): AsyncGenerator<FetchedForm2Page> { const perPage = clampPerPage(query.perPage); const maxPages = Math.min(query.maxPages ?? MAX_PAGES_SAFETY, MAX_PAGES_SAFETY); let page = 1; let yielded = 0;
    while (yielded < maxPages) { const body = await this.getForm2Page({ ...query, page, perPage }); const results = Array.isArray(body.results) ? body.results : []; if (results.length === 0) return;
      const pages = typeof body.pagination?.pages === "number" ? body.pagination.pages : page; yield { page, pages, perPage, results }; yielded += 1; if (yielded >= maxPages) return; if (page >= pages) return; page += 1;
      if (this.minDelayMs > 0) await this.sleepImpl(this.minDelayMs); } } async getForm2Page(query: FecForm2Query): Promise<FecForm2Page> { const url = this.buildForm2Url(query); return (await this.requestPage(url)) as FecForm2Page; }
  buildForm2Url(query: FecForm2Query): URL { const url = new URL(`${this.baseUrl}${FORM2_PATH}`); const perPage = clampPerPage(query.perPage); url.searchParams.set("api_key", this.apiKey); url.searchParams.set("sort", "load_timestamp");
    url.searchParams.set("sort_nulls_last", "true"); url.searchParams.set("per_page", String(perPage)); url.searchParams.set("page", String(query.page ?? 1)); for (const office of query.offices ?? ["H", "S", "P"]) { url.searchParams.append("candidate_office", office); }
    if (query.minLoadTimestamp) { url.searchParams.set("min_load_timestamp", fecLoadDate(query.minLoadTimestamp)); } return url; }
  async *iterateCandidateTotals(query: { cycle: number; state: string; maxPages?: number }): AsyncGenerator<Record<string, unknown>[]> { const cap = Math.min(Math.max(query.maxPages ?? 20, 1), 20);
    yield* this.recordPages("/candidates/totals/", { cycle: String(query.cycle), state: query.state, sort: "candidate_id" }, cap); }
  private async totals(kind: "candidate" | "committee", id: string, cycle: number) { const url = this.endpoint(`/${kind}/${encodeURIComponent(id)}/totals/`, { cycle: String(cycle) }); return (await this.getResults(url))[0] ?? null; }
  getCandidateTotals(id: string, cycle: number) { return this.totals("candidate", id, cycle); } getCommitteeTotals(id: string, cycle: number) { return this.totals("committee", id, cycle); }
  async getCandidateCommittees(candidateId: string, cycle: number): Promise<Record<string, unknown>[]> { const url = this.endpoint(`/candidate/${encodeURIComponent(candidateId)}/committees/`, { cycle: String(cycle), per_page: "20" }); return this.getResults(url); }
  async getScheduleEByCandidate(candidateId: string, cycle: number): Promise<Record<string, unknown>[]> { const url = this.endpoint("/schedules/schedule_e/by_candidate/", { candidate_id: candidateId, cycle: String(cycle), per_page: "100" });
    return this.getResults(url); } async *iterateCommitteeReports(committeeId: string, cycle: number, maxPages = 5): AsyncGenerator<Record<string, unknown>[]> { const cap = Math.min(Math.max(maxPages, 1), 5);
    yield* this.recordPages(`/committee/${encodeURIComponent(committeeId)}/reports/`, { cycle: String(cycle), sort: "-coverage_end_date" }, cap, this.minDelayMs); } private async *recordPages(path: string, params: Record<string, string>, cap: number, delayMs = 0) {
    for (let page = 1; page <= cap; page += 1) { const url = this.endpoint(path, { ...params, per_page: "100", page: String(page) }); const body = await this.requestPage(url); const results = asRecords(body.results); if (results.length === 0) return; yield results;
      const pages = typeof body.pagination?.pages === "number" ? body.pagination.pages : page; if (page >= pages) return; if (delayMs > 0) await this.sleepImpl(delayMs); } }
  private endpoint(path: string, params: Record<string, string>): URL { const url = new URL(`${this.baseUrl}${path}`); url.searchParams.set("api_key", this.apiKey); for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value); return url; }
  private async getResults(url: URL): Promise<Record<string, unknown>[]> { const body = await this.requestPage(url); return asRecords(body.results); } private async pace(): Promise<void> { if (this.hourlyLimit == null) return; const now = this.now();
    if (this.windowStarted == null || now - this.windowStarted >= 3_600_000) { this.windowStarted = now; this.callsInWindow = 0; } if (this.callsInWindow >= this.hourlyLimit) { const retryAfterMs = Math.max(0, this.windowStarted + 3_600_000 - now);
      throw new FecApiError(`FEC hourly limit of ${this.hourlyLimit} reached. Set FEC_HOURLY_LIMIT after FEC raises the key.`, 429, true, retryAfterMs); }
    if (this.lastCallAt != null && this.paceMs > 0) { const wait = this.lastCallAt + this.paceMs - now; if (wait > 0) await this.sleepImpl(wait); } this.lastCallAt = this.now(); this.callsInWindow += 1; }
  private async requestPage(url: URL): Promise<{ results?: unknown[]; pagination?: { pages?: number }; }> { await this.pace(); const path = `${url.pathname}${redactQuery(url)}`;
    return retry(() => fetchJson<{ results?: unknown[]; pagination?: { pages?: number } }>(url, { fetchImpl: this.fetchImpl, headers: { accept: "application/json", "user-agent": "candate-voter-ingest/0.1" },
        networkError: () => new FecApiError(`FEC request failed before a response (${path})`, 0, true), responseError: async (response) => { const detail = await errorSuffix(response); const { status } = response;
          return new FecApiError(`FEC request failed with HTTP ${status} (${path})${detail}`, status, status === 429 || status >= 500, retryAfterMs(response.headers.get("retry-after"), this.now()));
        } }), { tries: MAX_ATTEMPTS, sleep: this.sleepImpl, backoff: (attempt, error) => { if (!(error instanceof FecApiError) || !error.retryable) return null; const wait = this.backoffMs(attempt - 1, error.retryAfterMs); if (wait <= MAX_BACKOFF_MS) return wait;
          throw new FecApiError(`FEC rate limit window is longer than ${MAX_BACKOFF_MS / 1000}s (HTTP ${error.status}, ${path}). The ingest cursor is saved; run again after the window resets.`, error.status, true, error.retryAfterMs); } }); }
  private backoffMs(attempt: number, retryAfter: number | null): number { const exponential = Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt); const base = retryAfter == null ? exponential : Math.max(retryAfter, 0); const jitter = Math.floor(this.random() * 250);
    return base + jitter; } }
const DEFAULT_FEC_HOURLY_LIMIT = 900;
export function fecHourlyLimitFromEnv(env: Record<string, string | undefined> = process.env): number { const parsed = Number(envText(env.FEC_HOURLY_LIMIT) || NaN); return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_FEC_HOURLY_LIMIT; }

export function fecApiKeyFromEnv(env: Record<string, string | undefined> = process.env): string { const key = envText(env.FEC_API_KEY); if (!key) {
    throw new FecApiError("Set FEC_API_KEY. OpenFEC requires an api.data.gov key. DEMO_KEY is the public demo key and shares a very small hourly limit. A free key is at https://api.data.gov/signup/.", 0, false); } return key; }
function clampPerPage(value: number | undefined): number { if (value == null || !Number.isFinite(value)) return 100; return Math.min(100, Math.max(1, Math.floor(value))); }
function fecLoadDate(timestamp: string): string { const date = timestamp.trim().slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { throw new FecApiError("min_load_timestamp must start with YYYY-MM-DD", 0, false); } return date; }
function redactQuery(url: URL): string { const params = new URLSearchParams(url.search); if (params.has("api_key")) params.set("api_key", "redacted"); const query = params.toString(); return query ? `?${query}` : ""; }

function retryAfterMs(header: string | null, now: number): number | null { if (!header) return null; const seconds = Number(header); if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000); const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, date - now); return null; }
function asRecords(value: unknown): Record<string, unknown>[] { if (!Array.isArray(value)) return []; return value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item)); }

export type FinanceDirect = { scope: "cycle" | "period"; candidateId: string; raceId: string | null; name: string | null; committeeId: string | null; committeeName: string | null; cycle: number; receipts: number | null;
  disbursements: number | null; cashOnHand: number | null; debts: number | null; coverageStart: string | null; coverageEnd: string | null; fileNumber: string | null; receiptDate?: string | null; sourceUrl: string | null;
  sourceLabel: "FEC filing" | "FEC candidate totals" | "FEC committee report"; updatedAt: string; };

export type FinanceOutside = { candidateId: string; raceId: string | null; candidateName: string | null; committeeId: string; committeeName: string | null; support: "support" | "oppose"; cycle: number; total: number; count: number | null;
  sourceUrl: string | null; sourceLabel: "FEC independent expenditures"; updatedAt: string; };

export type TotalsWatermark = { source: "fec-totals"; lastRunAt: string | null; lastStatus: "running" | "success" | "partial" | "error" | "rate_limited"; lastError: string | null; httpStatus: number | null; retryAfterMs: number | null;
  candidatesSeen: number; directUpserted: number; periodsUpserted: number; outsideUpserted: number; cursorCycle: number | null; cursorCandidateId: string | null; updatedAt: string; };
export function fecImagePdf(image: string | null | undefined): string | null { const text = image?.trim() ?? ""; if (!/^\d{11,}$/.test(text)) return null; return `https://docquery.fec.gov/pdf/${text.slice(-3)}/${text}/${text}.pdf`; }
export function candidateTotalsUrl(candidateId: string, cycle: number): string { return `https://www.fec.gov/data/candidate/${candidateId}/?cycle=${cycle}&election_full=false`; }

export function scheduleEUrl(input: { candidateId: string; committeeId: string; cycle: number; support: "support" | "oppose"; }): string { const indicator = input.support === "support" ? "S" : "O";
  const params = new URLSearchParams({ data_type: "processed", candidate_id: input.candidateId, committee_id: input.committeeId, cycle: String(input.cycle), support_oppose_indicator: indicator });
  return `https://www.fec.gov/data/independent-expenditures/?${params.toString()}`; }
function financePartition(cycle: number, candidateId: string): string { return `FINANCE#${cycle}#${candidateId}`; }
function financeDirectSort(row: Pick<FinanceDirect, "scope" | "coverageEnd" | "fileNumber" | "committeeId">): string { if (row.scope === "cycle") return "CYCLE"; return `PERIOD#${row.coverageEnd ?? "none"}#${row.committeeId ?? "none"}#${row.fileNumber ?? "0"}`; }
function financeOutsideSort(row: Pick<FinanceOutside, "committeeId" | "support">): string { return `OUTSIDE#${row.committeeId}#${row.support === "support" ? "S" : "O"}`; }
function financeCyclePartition(cycle: number): string { return `FINANCE#${cycle}`; }

export function toDirectItem(row: FinanceDirect): Record<string, unknown> {
  return { pk: financePartition(row.cycle, row.candidateId), sk: financeDirectSort(row), [GSI1.partition]: financeCyclePartition(row.cycle), [GSI1.sort]: `${row.candidateId}#${financeDirectSort(row)}`, entityType: "finance-direct", ...row, updatedAt: row.updatedAt }; }

export function toOutsideItem(row: FinanceOutside): Record<string, unknown> {
  return { pk: financePartition(row.cycle, row.candidateId), sk: financeOutsideSort(row), [GSI1.partition]: financeCyclePartition(row.cycle), [GSI1.sort]: `${row.candidateId}#${financeOutsideSort(row)}`, entityType: "finance-outside", ...row, updatedAt: row.updatedAt }; }
type SkipReason = "missing-file-number" | "missing-load-timestamp" | "unsupported-office" | "invalid-election-year" | "missing-state" | "invalid-district" | "placeholder-name";
type MappedForm2 = { ok: true; race: Race; candidate: Candidate; filing: Filing; loadTimestamp: string; }; type MapForm2Result = MappedForm2 | { ok: false; reason: SkipReason };
const OFFICE_BY_CODE: Record<string, FederalOffice> = { P: "president", S: "senate", H: "house" };

export function mapForm2Filing(row: FecForm2Filing, input: { retrievedAt: string }): MapForm2Result { const fileNumber = parseFileNumber(row.file_number); if (fileNumber == null) return { ok: false, reason: "missing-file-number" };
  const loadTimestamp = normalizeLoadTimestamp(row.load_timestamp); if (!loadTimestamp) return { ok: false, reason: "missing-load-timestamp" }; const officeCode = (row.candidate_office ?? "").trim().toUpperCase(); const office = OFFICE_BY_CODE[officeCode];
  if (!office) return { ok: false, reason: "unsupported-office" }; const cycle = parseElectionYear(row.election_year); if (cycle == null) return { ok: false, reason: "invalid-election-year" }; const state = field(row, "election_state");
  if (office !== "president" && !state) { return { ok: false, reason: "missing-state" }; } const rawDistrict = office === "house" ? normalizeDistrict(row.candidate_district) : null; const district = office === "house" ? canonicalDistrict(state, rawDistrict) : null;
  if (office === "house" && (!district || !isListedHouseDistrict(state, district))) { return { ok: false, reason: "invalid-district" }; } const raceId = buildRaceId({ office, cycle, state, district }); const fecCandidateId = field(row, "candidate_id");
  const candidateId = fecCandidateId ?? `file-${fileNumber}`; const filingId = String(fileNumber); const sourceUrl = filingSourceUrl(row.pdf_url, row.image_number); const imageNumber = clean(row.image_number);
  const nameAsFiled = normalizeFiledName(clean(row.candidate_name)); const displayName = normalizePersonName(buildDisplayName(row)) ?? nameAsFiled; if (!displayName || isPlaceholderName(displayName)) { return { ok: false, reason: "placeholder-name" }; }
  const race: Race = { raceId, cycle, ...(office === "president" ? { office, state: null, district: null, title: "President", jurisdiction: "United States" } : contestFields(state!, district)),
    sourceUrl: fecContestSearchUrl({ office, cycle, state, district }), updatedAt: input.retrievedAt };
  const candidate: Candidate = { candidateId, raceId, displayName, nameAsFiled, office, partyAffiliation: field(row, "candidate_party"), fecCandidateId, sourceUrl: fecCandidateId ? `https://www.fec.gov/data/candidate/${fecCandidateId}/`
      : sourceUrl, sourceLoadedAt: loadTimestamp, updatedAt: input.retrievedAt };
  const filing: Filing = { filingId, candidateId, raceId, formType: "F2", fecFilingId: filingId, imageNumber, filedAt: null, fecLoadTimestamp: loadTimestamp, sourceUrl, retrievedAt: input.retrievedAt, updatedAt: input.retrievedAt };
  return { ok: true, race, candidate, filing, loadTimestamp }; }

export function normalizeLoadTimestamp(value: string | null | undefined): string | null { if (!value) return null; const trimmed = value.trim().replace("T", " "); const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/.exec(trimmed); if (!match) return null;
  return `${match[1]} ${match[2]}`; }

export function buildRaceId(input: { office: FederalOffice; cycle: number; state: string | null; district: string | null; }): string { if (input.office === "president") return `${input.cycle}-president`;
  if (input.office === "senate") return `${input.cycle}-senate-${input.state}`; return `${input.cycle}-house-${input.state}-${input.district}`; }
function parseFileNumber(value: FecForm2Filing["file_number"]): number | null { const parsed = typeof value === "number" ? value : Number(value); if (!Number.isInteger(parsed) || parsed <= 0) return null; return parsed; }
function parseElectionYear(value: FecForm2Filing["election_year"]): number | null { const parsed = typeof value === "number" ? value : Number(String(value ?? "").trim()); if (!Number.isInteger(parsed) || parsed < 1980 || parsed > 2100) return null; return parsed; }
const fields = { election_state: isPostalState, candidate_id: (id: string) => /^[A-Z0-9]{9}$/.test(id), candidate_party: (party: string) => party.length > 0 && party.length <= 10 };
function field(row: FecForm2Filing, key: keyof typeof fields) { const value = (row[key] ?? "").trim().toUpperCase(); return fields[key](value) ? value : null; }
function normalizeDistrict(value: string | null | undefined): string | null { const raw = (value ?? "").trim(); if (!/^\d{1,2}$/.test(raw)) return null; return raw.padStart(2, "0"); }

function buildDisplayName(row: FecForm2Filing): string | null { const parts = [row.candidate_first_name, row.candidate_middle_name, row.candidate_last_name] .map((part) => (part ?? "").trim()).filter((part) => part.length > 0);
  if (parts.length > 0) return parts.join(" "); const filed = clean(row.candidate_name); if (!filed) return null; const comma = filed.indexOf(","); if (comma === -1) return filed; const last = filed.slice(0, comma).trim(); const rest = filed.slice(comma + 1).trim();
  if (!last || !rest) return filed; return `${rest} ${last}`; }

export function fecContestSearchUrl(input: { office: FederalOffice; cycle: number; state: string | null; district: string | null; }): string { const officeCode = input.office === "president" ? "P" : input.office === "senate" ? "S" : "H";
  const url = new URL("https://www.fec.gov/data/candidates/"); url.searchParams.set("election_year", String(input.cycle)); url.searchParams.set("office", officeCode); if (input.office !== "president" && input.state) { url.searchParams.set("state", input.state); }
  if (input.office === "house" && input.district) { url.searchParams.set("district", input.district); } return url.toString(); }

function filingSourceUrl(pdfUrl: string | null | undefined, imageNumber: string | null | undefined): string | null { const pdf = fecHttpsUrl(pdfUrl); if (pdf) return pdf; const image = (imageNumber ?? "").trim();
  if (!/^\d{6,}$/.test(image)) return null; return `https://docquery.fec.gov/cgi-bin/fecimg/?${image}`; }

function fecHttpsUrl(value: string | null | undefined): string | null { if (!value) return null;
  try { const url = new URL(value); if (url.protocol !== "https:") return null; const host = url.hostname.toLowerCase(); if (host !== "fec.gov" && !host.endsWith(".fec.gov")) return null; return url.toString(); } catch { return null; } }

export function fromDirectItem(item: Record<string, unknown>): FinanceDirect | null { if (item.entityType !== "finance-direct") return null; if (item.scope !== "cycle" && item.scope !== "period") return null;
  if (typeof item.candidateId !== "string" || typeof item.cycle !== "number") return null; if (typeof item.updatedAt !== "string") return null; const label = item.sourceLabel;
  if (label !== "FEC filing" && label !== "FEC candidate totals" && label !== "FEC committee report") return null;
  return { scope: item.scope, candidateId: item.candidateId, raceId: stringOrNull(item.raceId), name: stringOrNull(item.name), committeeId: stringOrNull(item.committeeId), committeeName: stringOrNull(item.committeeName), cycle: item.cycle,
    receipts: numberOrNull(item.receipts), disbursements: numberOrNull(item.disbursements), cashOnHand: numberOrNull(item.cashOnHand), debts: numberOrNull(item.debts), coverageStart: stringOrNull(item.coverageStart),
    coverageEnd: stringOrNull(item.coverageEnd), fileNumber: stringOrNull(item.fileNumber), receiptDate: stringOrNull(item.receiptDate), sourceUrl: stringOrNull(item.sourceUrl), sourceLabel: label, updatedAt: item.updatedAt }; }

export function fromOutsideItem(item: Record<string, unknown>): FinanceOutside | null { if (item.entityType !== "finance-outside") return null; if (typeof item.candidateId !== "string" || typeof item.committeeId !== "string") return null;
  if (typeof item.cycle !== "number" || typeof item.total !== "number" || typeof item.updatedAt !== "string") return null; if (item.support !== "support" && item.support !== "oppose") return null;
  return { candidateId: item.candidateId, raceId: stringOrNull(item.raceId), candidateName: stringOrNull(item.candidateName), committeeId: item.committeeId, committeeName: stringOrNull(item.committeeName), support: item.support,
    cycle: item.cycle, total: item.total, count: numberOrNull(item.count), sourceUrl: stringOrNull(item.sourceUrl), sourceLabel: "FEC independent expenditures", updatedAt: item.updatedAt }; }

export function fromTotalsWatermark(item: Record<string, unknown>): TotalsWatermark | null { if (item.entityType !== "totalsWatermark" || item.source !== "fec-totals") return null; const status = item.lastStatus;
  if (status !== "running" && status !== "success" && status !== "partial" && status !== "error" && status !== "rate_limited") return null; if (typeof item.updatedAt !== "string") return null;
  return { source: "fec-totals", lastRunAt: stringOrNull(item.lastRunAt), lastStatus: status, lastError: stringOrNull(item.lastError), httpStatus: numberOrNull(item.httpStatus), retryAfterMs: numberOrNull(item.retryAfterMs),
    candidatesSeen: numberOrZero(item.candidatesSeen), directUpserted: numberOrZero(item.directUpserted), periodsUpserted: numberOrZero(item.periodsUpserted), outsideUpserted: numberOrZero(item.outsideUpserted),
    cursorCycle: numberOrNull(item.cursorCycle), cursorCandidateId: stringOrNull(item.cursorCandidateId), updatedAt: item.updatedAt }; }
function stringOrNull(value: unknown): string | null { return typeof value === "string" && value.length > 0 ? value : null; }
function numberOrNull(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) ? value : null; }
function numberOrZero(value: unknown): number { return typeof value === "number" && Number.isFinite(value) ? value : 0; }
