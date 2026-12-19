import {
  HttpError,
  delay,
  envText,
  errorSuffix,
  fetchJson,
  numberFromEnv,
  parseMoney as money,
  remainingMs,
  retry,
  text as clean
} from "./site";
import {
  buildRaceId,
  fecContestSearchUrl,
  GSI1,
  candidateStatesFromEnv,
  canonicalDistrict,
  contestFields,
  cyclesFromEnv,
  includesCandidateState,
  isListedHouseDistrict,
  isPlaceholderName,
  isPostalState,
  normalizeFiledName,
  normalizePersonName,
  presidentialPersonKey,
  type Candidate,
  type FederalOffice,
  type Filing,
  type IngestWatermark,
  type Race
} from "./model";
import { createDynamoRepository, type VoterRepository } from "./store";
import { default as snapshot } from "../../data/ky-fec-breakdown.json";
export { buildRaceId, fecContestSearchUrl };
export type FecForm2Filing = {
  candidate_id?: string | null;
  candidate_first_name?: string | null;
  candidate_middle_name?: string | null;
  candidate_last_name?: string | null;
  candidate_name?: string | null;
  candidate_office?: string | null;
  candidate_party?: string | null;
  candidate_district?: string | null;
  election_state?: string | null;
  election_year?: string | number | null;
  file_number?: number | string | null;
  image_number?: string | null;
  load_timestamp?: string | null;
  pdf_url?: string | null;
};
type FecForm2Page = {
  api_version?: string;
  pagination?: { count?: number; page?: number; pages?: number; per_page?: number; is_count_exact?: boolean; };
  results?: FecForm2Filing[];
};
type FecForm2Query = { minLoadTimestamp?: string | null; page?: number; perPage?: number; offices?: ReadonlyArray<"H" | "S" | "P">; };
const FEC_API_BASE_URL = "https://api.open.fec.gov/v1";
const FORM2_PATH = "/efile/form2/";
const MAX_PAGES_SAFETY = 500;
const MAX_ATTEMPTS = 5;
const MAX_BACKOFF_MS = 120_000;
export class FecApiError extends HttpError {
  readonly retryable: boolean;
  readonly retryAfterMs: number | null;
  constructor(message: string, status: number, retryable: boolean, retryAfterMs: number | null = null) {
    super(status, message);
    this.name = "FecApiError";
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}
type FecClientOptions = {
  apiKey: string;
  baseUrl?: string;
  minDelayMs?: number;
  hourlyLimit?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
};
export type FetchedForm2Page = { page: number; pages: number; perPage: number; results: FecForm2Filing[]; };
export class FecClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly minDelayMs: number;
  private readonly hourlyLimit: number | null;
  private readonly paceMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly random: () => number;
  private windowStarted: number | null = null;
  private callsInWindow = 0;
  private lastCallAt: number | null = null;
  constructor(options: FecClientOptions) {
    const apiKey = options.apiKey.trim();
    if (!apiKey) {
      throw new FecApiError("Set FEC_API_KEY. OpenFEC requires an api.data.gov key. DEMO_KEY is the public demo key and shares a very small hourly limit. A free key is at https://api.data.gov/signup/.", 0, false);
    }
    this.apiKey = apiKey;
    this.baseUrl = (options.baseUrl ?? FEC_API_BASE_URL).replace(/\/+$/, "");
    this.minDelayMs = options.minDelayMs ?? 250;
    this.hourlyLimit = options.hourlyLimit ?? null;
    this.paceMs = this.hourlyLimit ? Math.max(this.minDelayMs, Math.ceil(3_600_000 / this.hourlyLimit)) : 0;
    this.fetchImpl = options.fetch ?? fetch;
    this.sleepImpl = options.sleep ?? delay;
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
  }
  async *iterateForm2(query: FecForm2Query & { maxPages?: number; } = {}): AsyncGenerator<FetchedForm2Page> {
    const perPage = clampPerPage(query.perPage);
    const maxPages = Math.min(query.maxPages ?? MAX_PAGES_SAFETY, MAX_PAGES_SAFETY);
    let page = 1;
    let yielded = 0;
    while (yielded < maxPages) {
      const body = await this.getForm2Page({ ...query, page, perPage });
      const results = Array.isArray(body.results) ? body.results : [];
      if (results.length === 0) return;
      const pages = typeof body.pagination?.pages === "number" ? body.pagination.pages : page;
      yield { page, pages, perPage, results };
      yielded += 1;
      if (yielded >= maxPages) return;
      if (page >= pages) return;
      page += 1;
      if (this.minDelayMs > 0) await this.sleepImpl(this.minDelayMs);
    }
  }
  async getForm2Page(query: FecForm2Query): Promise<FecForm2Page> {
    const url = this.buildForm2Url(query);
    return (await this.requestPage(url)) as FecForm2Page;
  }
  buildForm2Url(query: FecForm2Query): URL {
    const url = new URL(`${this.baseUrl}${FORM2_PATH}`);
    const perPage = clampPerPage(query.perPage);
    url.searchParams.set("api_key", this.apiKey);
    url.searchParams.set("sort", "load_timestamp");
    url.searchParams.set("sort_nulls_last", "true");
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("page", String(query.page ?? 1));
    for (const office of query.offices ?? ["H", "S", "P"]) {
      url.searchParams.append("candidate_office", office);
    }
    if (query.minLoadTimestamp) {
      url.searchParams.set("min_load_timestamp", fecLoadDate(query.minLoadTimestamp));
    }
    return url;
  }
  async *iterateCandidateTotals(query: { cycle: number; state: string; maxPages?: number; }): AsyncGenerator<Record<string, unknown>[]> {
    const cap = Math.min(Math.max(query.maxPages ?? 20, 1), 20);
    yield* this.recordPages("/candidates/totals/", { cycle: String(query.cycle), state: query.state, sort: "candidate_id" }, cap);
  }
  private async totals(kind: "candidate" | "committee", id: string, cycle: number) {
    const url = this.endpoint(`/${kind}/${encodeURIComponent(id)}/totals/`, { cycle: String(cycle) });
    return (await this.getResults(url))[0] ?? null;
  }
  getCandidateTotals(id: string, cycle: number) {
    return this.totals("candidate", id, cycle);
  }
  getCommitteeTotals(id: string, cycle: number) {
    return this.totals("committee", id, cycle);
  }
  async getCandidateCommittees(candidateId: string, cycle: number): Promise<Record<string, unknown>[]> {
    const url = this.endpoint(`/candidate/${encodeURIComponent(candidateId)}/committees/`, { cycle: String(cycle), per_page: "20" });
    return this.getResults(url);
  }
  async getScheduleEByCandidate(candidateId: string, cycle: number): Promise<Record<string, unknown>[]> {
    const url = this.endpoint("/schedules/schedule_e/by_candidate/", { candidate_id: candidateId, cycle: String(cycle), per_page: "100" });
    return this.getResults(url);
  }
  async *iterateCommitteeReports(committeeId: string, cycle: number, maxPages = 5): AsyncGenerator<Record<string, unknown>[]> {
    const cap = Math.min(Math.max(maxPages, 1), 5);
    yield* this.recordPages(`/committee/${encodeURIComponent(committeeId)}/reports/`, {
      cycle: String(cycle),
      sort: "-coverage_end_date"
    }, cap, this.minDelayMs);
  }
  private async *recordPages(path: string, params: Record<string, string>, cap: number, delayMs = 0) {
    for (let page = 1; page <= cap; page += 1) {
      const url = this.endpoint(path, { ...params, per_page: "100", page: String(page) });
      const body = await this.requestPage(url);
      const results = asRecords(body.results);
      if (results.length === 0) return;
      yield results;
      const pages = typeof body.pagination?.pages === "number" ? body.pagination.pages : page;
      if (page >= pages) return;
      if (delayMs > 0) await this.sleepImpl(delayMs);
    }
  }
  private endpoint(path: string, params: Record<string, string>): URL {
    const url = new URL(`${this.baseUrl}${path}`);
    url.searchParams.set("api_key", this.apiKey);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url;
  }
  private async getResults(url: URL): Promise<Record<string, unknown>[]> {
    const body = await this.requestPage(url);
    return asRecords(body.results);
  }
  private async pace(): Promise<void> {
    if (this.hourlyLimit == null) return;
    const now = this.now();
    if (this.windowStarted == null || now - this.windowStarted >= 3_600_000) {
      this.windowStarted = now;
      this.callsInWindow = 0;
    }
    if (this.callsInWindow >= this.hourlyLimit) {
      const retryAfterMs = Math.max(0, this.windowStarted + 3_600_000 - now);
      throw new FecApiError(`FEC hourly limit of ${this.hourlyLimit} reached. Set FEC_HOURLY_LIMIT after FEC raises the key.`, 429, true, retryAfterMs);
    }
    if (this.lastCallAt != null && this.paceMs > 0) {
      const wait = this.lastCallAt + this.paceMs - now;
      if (wait > 0) await this.sleepImpl(wait);
    }
    this.lastCallAt = this.now();
    this.callsInWindow += 1;
  }
  private async requestPage(url: URL): Promise<{ results?: unknown[]; pagination?: { pages?: number; }; }> {
    await this.pace();
    const path = `${url.pathname}${redactQuery(url)}`;
    return retry(() => fetchJson<{ results?: unknown[]; pagination?: { pages?: number; }; }>(url, {
      fetchImpl: this.fetchImpl,
      headers: { accept: "application/json", "user-agent": "candate-voter-ingest/0.1" },
      networkError: () => new FecApiError(`FEC request failed before a response (${path})`, 0, true),
      responseError: async response => {
        const detail = await errorSuffix(response);
        const { status } = response;
        return new FecApiError(`FEC request failed with HTTP ${status} (${path})${detail}`, status, status === 429 || status >= 500, retryAfterMs(response.headers.get("retry-after"), this.now()));
      }
    }), {
      tries: MAX_ATTEMPTS,
      sleep: this.sleepImpl,
      backoff: (attempt, error) => {
        if (!(error instanceof FecApiError) || !error.retryable) return null;
        const wait = this.backoffMs(attempt - 1, error.retryAfterMs);
        if (wait <= MAX_BACKOFF_MS) return wait;
        throw new FecApiError(`FEC rate limit window is longer than ${MAX_BACKOFF_MS / 1000}s (HTTP ${error.status}, ${path}). The ingest cursor is saved; run again after the window resets.`, error.status, true, error.retryAfterMs);
      }
    });
  }
  private backoffMs(attempt: number, retryAfter: number | null): number {
    const exponential = Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt);
    const base = retryAfter == null ? exponential : Math.max(retryAfter, 0);
    const jitter = Math.floor(this.random() * 250);
    return base + jitter;
  }
}
const DEFAULT_FEC_HOURLY_LIMIT = 900;

export function fecHourlyLimitFromEnv(env: Record<string, string | undefined> = process.env): number {
  const parsed = Number(envText(env.FEC_HOURLY_LIMIT) || NaN);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_FEC_HOURLY_LIMIT;
}

export function fecApiKeyFromEnv(env: Record<string, string | undefined> = process.env): string {
  const key = envText(env.FEC_API_KEY);
  if (!key) {
    throw new FecApiError("Set FEC_API_KEY. OpenFEC requires an api.data.gov key. DEMO_KEY is the public demo key and shares a very small hourly limit. A free key is at https://api.data.gov/signup/.", 0, false);
  }
  return key;
}

function clampPerPage(value: number | undefined): number {
  if (value == null || !Number.isFinite(value)) return 100;
  return Math.min(100, Math.max(1, Math.floor(value)));
}

function fecLoadDate(timestamp: string): string {
  const date = timestamp.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new FecApiError("min_load_timestamp must start with YYYY-MM-DD", 0, false);
  }
  return date;
}

function redactQuery(url: URL): string {
  const params = new URLSearchParams(url.search);
  if (params.has("api_key")) params.set("api_key", "redacted");
  const query = params.toString();
  return query ? `?${query}` : "";
}

function retryAfterMs(header: string | null, now: number): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, date - now);
  return null;
}

function asRecords(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item));
}
export type FinanceDirect = {
  scope: "cycle" | "period";
  candidateId: string;
  raceId: string | null;
  name: string | null;
  committeeId: string | null;
  committeeName: string | null;
  cycle: number;
  receipts: number | null;
  disbursements: number | null;
  cashOnHand: number | null;
  debts: number | null;
  coverageStart: string | null;
  coverageEnd: string | null;
  fileNumber: string | null;
  receiptDate?: string | null;
  sourceUrl: string | null;
  sourceLabel: "FEC filing" | "FEC candidate totals" | "FEC committee report";
  updatedAt: string;
};
export type FinanceOutside = {
  candidateId: string;
  raceId: string | null;
  candidateName: string | null;
  committeeId: string;
  committeeName: string | null;
  support: "support" | "oppose";
  cycle: number;
  total: number;
  count: number | null;
  sourceUrl: string | null;
  sourceLabel: "FEC independent expenditures";
  updatedAt: string;
};
export type TotalsWatermark = {
  source: "fec-totals";
  lastRunAt: string | null;
  lastStatus: "running" | "success" | "partial" | "error" | "rate_limited";
  lastError: string | null;
  httpStatus: number | null;
  retryAfterMs: number | null;
  candidatesSeen: number;
  directUpserted: number;
  periodsUpserted: number;
  outsideUpserted: number;
  cursorCycle: number | null;
  cursorCandidateId: string | null;
  updatedAt: string;
};

export function fecImagePdf(image: string | null | undefined): string | null {
  const text = image?.trim() ?? "";
  if (!/^\d{11,}$/.test(text)) return null;
  return `https://docquery.fec.gov/pdf/${text.slice(-3)}/${text}/${text}.pdf`;
}

export function candidateTotalsUrl(candidateId: string, cycle: number): string {
  return `https://www.fec.gov/data/candidate/${candidateId}/?cycle=${cycle}&election_full=false`;
}

export function scheduleEUrl(input: { candidateId: string; committeeId: string; cycle: number; support: "support" | "oppose"; }): string {
  const indicator = input.support === "support" ? "S" : "O";
  const params = new URLSearchParams({
    data_type: "processed",
    candidate_id: input.candidateId,
    committee_id: input.committeeId,
    cycle: String(input.cycle),
    support_oppose_indicator: indicator
  });
  return `https://www.fec.gov/data/independent-expenditures/?${params.toString()}`;
}

function financePartition(cycle: number, candidateId: string): string {
  return `FINANCE#${cycle}#${candidateId}`;
}

function financeDirectSort(row: Pick<FinanceDirect, "scope" | "coverageEnd" | "fileNumber" | "committeeId">): string {
  if (row.scope === "cycle") return "CYCLE";
  return `PERIOD#${row.coverageEnd ?? "none"}#${row.committeeId ?? "none"}#${row.fileNumber ?? "0"}`;
}

function financeOutsideSort(row: Pick<FinanceOutside, "committeeId" | "support">): string {
  return `OUTSIDE#${row.committeeId}#${row.support === "support" ? "S" : "O"}`;
}

function financeCyclePartition(cycle: number): string {
  return `FINANCE#${cycle}`;
}

export function toDirectItem(row: FinanceDirect): Record<string, unknown> {
  return {
    pk: financePartition(row.cycle, row.candidateId),
    sk: financeDirectSort(row),
    [GSI1.partition]: financeCyclePartition(row.cycle),
    [GSI1.sort]: `${row.candidateId}#${financeDirectSort(row)}`,
    entityType: "finance-direct",
    ...row,
    updatedAt: row.updatedAt
  };
}

export function toOutsideItem(row: FinanceOutside): Record<string, unknown> {
  return {
    pk: financePartition(row.cycle, row.candidateId),
    sk: financeOutsideSort(row),
    [GSI1.partition]: financeCyclePartition(row.cycle),
    [GSI1.sort]: `${row.candidateId}#${financeOutsideSort(row)}`,
    entityType: "finance-outside",
    ...row,
    updatedAt: row.updatedAt
  };
}
type SkipReason = "missing-file-number" | "missing-load-timestamp" | "unsupported-office" | "invalid-election-year" | "missing-state" | "invalid-district" | "placeholder-name";
type MappedForm2 = { ok: true; race: Race; candidate: Candidate; filing: Filing; loadTimestamp: string; };
type MapForm2Result = MappedForm2 | { ok: false; reason: SkipReason; };
const OFFICE_BY_CODE: Record<string, FederalOffice> = { P: "president", S: "senate", H: "house" };

export function mapForm2Filing(row: FecForm2Filing, input: { retrievedAt: string; }): MapForm2Result {
  const fileNumber = parseFileNumber(row.file_number);
  if (fileNumber == null) return { ok: false, reason: "missing-file-number" };
  const loadTimestamp = normalizeLoadTimestamp(row.load_timestamp);
  if (!loadTimestamp) return { ok: false, reason: "missing-load-timestamp" };
  const officeCode = (row.candidate_office ?? "").trim().toUpperCase();
  const office = OFFICE_BY_CODE[officeCode];
  if (!office) return { ok: false, reason: "unsupported-office" };
  const cycle = parseElectionYear(row.election_year);
  if (cycle == null) return { ok: false, reason: "invalid-election-year" };
  const state = field(row, "election_state");
  if (office !== "president" && !state) {
    return { ok: false, reason: "missing-state" };
  }
  const rawDistrict = office === "house" ? normalizeDistrict(row.candidate_district) : null;
  const district = office === "house" ? canonicalDistrict(state, rawDistrict) : null;
  if (office === "house" && (!district || !isListedHouseDistrict(state, district))) {
    return { ok: false, reason: "invalid-district" };
  }
  const raceId = buildRaceId({ office, cycle, state, district });
  const fecCandidateId = field(row, "candidate_id");
  const candidateId = fecCandidateId ?? `file-${fileNumber}`;
  const filingId = String(fileNumber);
  const sourceUrl = filingSourceUrl(row.pdf_url, row.image_number);
  const imageNumber = clean(row.image_number);
  const nameAsFiled = normalizeFiledName(clean(row.candidate_name));
  const displayName = normalizePersonName(buildDisplayName(row)) ?? nameAsFiled;
  if (!displayName || isPlaceholderName(displayName)) {
    return { ok: false, reason: "placeholder-name" };
  }
  const race: Race = {
    raceId,
    cycle,
    ...(office === "president" ? {
      office,
      state: null,
      district: null,
      title: "President",
      jurisdiction: "United States"
    } : contestFields(state!, district)),
    sourceUrl: fecContestSearchUrl({ office, cycle, state, district }),
    updatedAt: input.retrievedAt
  };
  const candidate: Candidate = {
    candidateId,
    raceId,
    displayName,
    nameAsFiled,
    office,
    partyAffiliation: field(row, "candidate_party"),
    fecCandidateId,
    sourceUrl: fecCandidateId ? `https://www.fec.gov/data/candidate/${fecCandidateId}/` : sourceUrl,
    sourceLoadedAt: loadTimestamp,
    updatedAt: input.retrievedAt
  };
  const filing: Filing = {
    filingId,
    candidateId,
    raceId,
    formType: "F2",
    fecFilingId: filingId,
    imageNumber,
    filedAt: null,
    fecLoadTimestamp: loadTimestamp,
    sourceUrl,
    retrievedAt: input.retrievedAt,
    updatedAt: input.retrievedAt
  };
  return { ok: true, race, candidate, filing, loadTimestamp };
}

export function normalizeLoadTimestamp(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace("T", " ");
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/.exec(trimmed);
  if (!match) return null;
  return `${match[1]} ${match[2]}`;
}

function parseFileNumber(value: FecForm2Filing["file_number"]): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

function parseElectionYear(value: FecForm2Filing["election_year"]): number | null {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isInteger(parsed) || parsed < 1980 || parsed > 2100) return null;
  return parsed;
}
const fields = {
  election_state: isPostalState,
  candidate_id: (id: string) => /^[A-Z0-9]{9}$/.test(id),
  candidate_party: (party: string) => party.length > 0 && party.length <= 10
};

function field(row: FecForm2Filing, key: keyof typeof fields) {
  const value = (row[key] ?? "").trim().toUpperCase();
  return fields[key](value) ? value : null;
}

function normalizeDistrict(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!/^\d{1,2}$/.test(raw)) return null;
  return raw.padStart(2, "0");
}

function buildDisplayName(row: FecForm2Filing): string | null {
  const parts = [row.candidate_first_name, row.candidate_middle_name, row.candidate_last_name].map(part => (part ?? "").trim()).filter(part => part.length > 0);
  if (parts.length > 0) return parts.join(" ");
  const filed = clean(row.candidate_name);
  if (!filed) return null;
  const comma = filed.indexOf(",");
  if (comma === -1) return filed;
  const last = filed.slice(0, comma).trim();
  const rest = filed.slice(comma + 1).trim();
  if (!last || !rest) return filed;
  return `${rest} ${last}`;
}

function filingSourceUrl(pdfUrl: string | null | undefined, imageNumber: string | null | undefined): string | null {
  const pdf = fecHttpsUrl(pdfUrl);
  if (pdf) return pdf;
  const image = (imageNumber ?? "").trim();
  if (!/^\d{6,}$/.test(image)) return null;
  return `https://docquery.fec.gov/cgi-bin/fecimg/?${image}`;
}

function fecHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (host !== "fec.gov" && !host.endsWith("./finance/.fec.gov")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function fromDirectItem(item: Record<string, unknown>): FinanceDirect | null {
  if (item.entityType !== "finance-direct") return null;
  if (item.scope !== "cycle" && item.scope !== "period") return null;
  if (typeof item.candidateId !== "string" || typeof item.cycle !== "number") return null;
  if (typeof item.updatedAt !== "string") return null;
  const label = item.sourceLabel;
  if (label !== "FEC filing" && label !== "FEC candidate totals" && label !== "FEC committee report") return null;
  return {
    scope: item.scope,
    candidateId: item.candidateId,
    raceId: stringOrNull(item.raceId),
    name: stringOrNull(item.name),
    committeeId: stringOrNull(item.committeeId),
    committeeName: stringOrNull(item.committeeName),
    cycle: item.cycle,
    receipts: numberOrNull(item.receipts),
    disbursements: numberOrNull(item.disbursements),
    cashOnHand: numberOrNull(item.cashOnHand),
    debts: numberOrNull(item.debts),
    coverageStart: stringOrNull(item.coverageStart),
    coverageEnd: stringOrNull(item.coverageEnd),
    fileNumber: stringOrNull(item.fileNumber),
    receiptDate: stringOrNull(item.receiptDate),
    sourceUrl: stringOrNull(item.sourceUrl),
    sourceLabel: label,
    updatedAt: item.updatedAt
  };
}

export function fromOutsideItem(item: Record<string, unknown>): FinanceOutside | null {
  if (item.entityType !== "finance-outside") return null;
  if (typeof item.candidateId !== "string" || typeof item.committeeId !== "string") return null;
  if (typeof item.cycle !== "number" || typeof item.total !== "number" || typeof item.updatedAt !== "string") return null;
  if (item.support !== "support" && item.support !== "oppose") return null;
  return {
    candidateId: item.candidateId,
    raceId: stringOrNull(item.raceId),
    candidateName: stringOrNull(item.candidateName),
    committeeId: item.committeeId,
    committeeName: stringOrNull(item.committeeName),
    support: item.support,
    cycle: item.cycle,
    total: item.total,
    count: numberOrNull(item.count),
    sourceUrl: stringOrNull(item.sourceUrl),
    sourceLabel: "FEC independent expenditures",
    updatedAt: item.updatedAt
  };
}

export function fromTotalsWatermark(item: Record<string, unknown>): TotalsWatermark | null {
  if (item.entityType !== "totalsWatermark" || item.source !== "fec-totals") return null;
  const status = item.lastStatus;
  if (status !== "running" && status !== "success" && status !== "partial" && status !== "error" && status !== "rate_limited") return null;
  if (typeof item.updatedAt !== "string") return null;
  return {
    source: "fec-totals",
    lastRunAt: stringOrNull(item.lastRunAt),
    lastStatus: status,
    lastError: stringOrNull(item.lastError),
    httpStatus: numberOrNull(item.httpStatus),
    retryAfterMs: numberOrNull(item.retryAfterMs),
    candidatesSeen: numberOrZero(item.candidatesSeen),
    directUpserted: numberOrZero(item.directUpserted),
    periodsUpserted: numberOrZero(item.periodsUpserted),
    outsideUpserted: numberOrZero(item.outsideUpserted),
    cursorCycle: numberOrNull(item.cursorCycle),
    cursorCandidateId: stringOrNull(item.cursorCandidateId),
    updatedAt: item.updatedAt
  };
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
type Metrics = { pages: number; rows: number; batches: number; };
type Ingest<Page, Row> = {
  pages: AsyncIterable<Page> | Iterable<Page>;
  rows: (page: Page, metrics: Metrics) => readonly Row[];
  writeBatch: (batch: readonly Row[], page: Page, metrics: Metrics) => Promise<void>;
  checkpoint?: (page: Page, metrics: Metrics) => Promise<void>;
  shouldContinue?: () => boolean;
  maxPages?: number;
  batchSize?: number;
  retryWrites?: Parameters<typeof retry>[1];
};

export async function defineIngest<Page, Row>({
  pages,
  rows,
  writeBatch,
  checkpoint,
  shouldContinue,
  maxPages,
  batchSize = 25,
  retryWrites
}: Ingest<Page, Row>) {
  if (!Number.isInteger(batchSize) || batchSize < 1) throw new RangeError("Invalid batch size");
  const metrics = { pages: 0, rows: 0, batches: 0 };
  for await (const page of pages) {
    if (shouldContinue && !shouldContinue()) return { ...metrics, partial: true };
    metrics.pages++;
    const records = rows(page, metrics);
    for (let offset = 0; offset < records.length; offset += batchSize) {
      const batch = records.slice(offset, offset + batchSize);
      const write = () => writeBatch(batch, page, metrics);
      if (retryWrites) await retry(write, retryWrites);else await write();
      metrics.rows += batch.length;
      metrics.batches++;
    }
    await checkpoint?.(page, metrics);
    if (maxPages != null && metrics.pages >= maxPages) break;
  }
  return { ...metrics, partial: false };
}

export function ingestDependencies(defaultDelay: number) {
  let repo: ReturnType<typeof createDynamoRepository> | undefined;
  return () => {
    repo ??= createDynamoRepository();
    const fec = new FecClient({
      apiKey: fecApiKeyFromEnv(),
      baseUrl: process.env.FEC_API_BASE_URL,
      minDelayMs: numberFromEnv(process.env.FEC_MIN_DELAY_MS) ?? defaultDelay,
      hourlyLimit: fecHourlyLimitFromEnv()
    });
    return { repo, fec, states: candidateStatesFromEnv() };
  };
}

export function nextWatermark(input: { current: string | null; timestamps: string[]; pageIsFull: boolean; }): string | null {
  if (input.timestamps.length === 0) return input.current;
  const sorted = [...input.timestamps].sort((a, b) => a.localeCompare(b));
  const max = sorted[sorted.length - 1] ?? null;
  if (!max) return input.current;
  if (!input.pageIsFull) return later(input.current, max);
  let belowMax: string | null = null;
  for (const timestamp of sorted) {
    if (timestamp < max) belowMax = timestamp;
  }
  if (!belowMax) return input.current;
  return later(input.current, belowMax);
}

function later(current: string | null, candidate: string): string {
  if (current == null || candidate > current) return candidate;
  return current;
}

function notBefore(floor: string | null, candidate: string | null): string | null {
  if (candidate == null) return floor;
  return later(floor, candidate);
}
type IngestLogger = {
  info: (message: string, extra?: Record<string, unknown>) => void;
  error: (message: string, extra?: Record<string, unknown>) => void;
};
type IngestSummary = {
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  pagesFetched: number;
  filingsSeen: number;
  filingsUpserted: number;
  candidatesApplied: number;
  candidatesKeptNewer: number;
  racesTouched: number;
  cyclesTouched: number[];
  skipped: number;
  skipReasons: Record<string, number>;
  watermark: string | null;
  stoppedBecause: "complete" | "max_pages";
};
type RunIngestOptions = {
  repo: VoterRepository;
  fec: Pick<FecClient, "iterateForm2">;
  now?: () => Date;
  maxPages?: number;
  perPage?: number;
  states?: ReadonlySet<string>;
  minLoadTimestamp?: string | null;
  resetWatermark?: boolean;
  dryRun?: boolean;
  logger?: IngestLogger;
};

export async function runIngest(options: RunIngestOptions): Promise<IngestSummary> {
  const now = options.now ?? (() => new Date());
  const logger = options.logger ?? consoleLogger();
  const startedAt = now().toISOString();
  const stored = options.resetWatermark ? null : await options.repo.getWatermark();
  const storedCursor = stored?.lastLoadTimestamp ?? null;
  let cursor = options.minLoadTimestamp !== undefined ? options.minLoadTimestamp : storedCursor;
  const skipReasons: Record<string, number> = {};
  const races = new Set<string>();
  const cycles = new Set<number>();
  let pagesFetched = 0;
  let filingsSeen = 0;
  let filingsUpserted = 0;
  let candidatesApplied = 0;
  let candidatesKeptNewer = 0;
  let skipped = 0;
  let stoppedBecause: IngestSummary["stoppedBecause"] = "complete";
  const perPage = options.perPage ?? 100;
  const seenPerson = new Map<string, string>();
  try {
    let retrievedAt = "";
    let timestamps: string[] = [];
    await defineIngest({
      pages: options.fec.iterateForm2({ minLoadTimestamp: cursor, perPage, maxPages: options.maxPages }),
      maxPages: options.maxPages,
      rows(page, metrics) {
        pagesFetched = metrics.pages;
        retrievedAt = now().toISOString();
        timestamps = [];
        return page.results;
      },
      async writeBatch(batch) {
        for (const row of batch) {
          filingsSeen += 1;
          const normalized = normalizeLoadTimestamp(row.load_timestamp);
          if (normalized) timestamps.push(normalized);
          const mapped = mapForm2Filing(row, { retrievedAt });
          if (!mapped.ok) {
            skipped += 1;
            skipReasons[mapped.reason] = (skipReasons[mapped.reason] ?? 0) + 1;
            continue;
          }
          if (!includesCandidateState(options.states, mapped.race.state)) {
            skipped += 1;
            skipReasons.state_filtered = (skipReasons.state_filtered ?? 0) + 1;
            continue;
          }
          const identity = await assignPresidentialIdentity(options.repo, mapped.candidate, mapped.filing, seenPerson);
          await options.repo.upsertRace(mapped.race);
          races.add(mapped.race.raceId);
          if (mapped.race.cycle != null) cycles.add(mapped.race.cycle);
          const candidateResult = await options.repo.upsertCandidate(identity.candidate);
          if (candidateResult === "applied") candidatesApplied += 1;else candidatesKeptNewer += 1;
          await options.repo.upsertFiling(identity.filing);
          filingsUpserted += 1;
        }
      },
      async checkpoint(page) {
        cursor = nextWatermark({ current: cursor, timestamps, pageIsFull: page.results.length >= page.perPage });
        const persistedCursor = notBefore(storedCursor, cursor);
        await options.repo.saveWatermark(watermarkBody({
          cursor: persistedCursor,
          now: retrievedAt,
          status: "running",
          error: null,
          pagesFetched,
          filingsUpserted,
          skipped
        }));
        logger.info("ingest page stored", {
          page: page.page,
          pages: page.pages,
          rows: page.results.length,
          watermark: persistedCursor,
          dryRun: options.dryRun ?? false
        });
        const hitCap = options.maxPages != null && pagesFetched >= options.maxPages;
        if (hitCap && page.results.length >= page.perPage) {
          stoppedBecause = "max_pages";
        }
      }
    });
    const finishedAt = now().toISOString();
    const persistedCursor = notBefore(storedCursor, cursor);
    await options.repo.saveWatermark(watermarkBody({
      cursor: persistedCursor,
      now: finishedAt,
      status: "success",
      error: null,
      pagesFetched,
      filingsUpserted,
      skipped
    }));
    return {
      dryRun: options.dryRun ?? false,
      startedAt,
      finishedAt,
      pagesFetched,
      filingsSeen,
      filingsUpserted,
      candidatesApplied,
      candidatesKeptNewer,
      racesTouched: races.size,
      cyclesTouched: [...cycles].sort((a, b) => a - b),
      skipped,
      skipReasons,
      watermark: persistedCursor,
      stoppedBecause
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed";
    const persistedCursor = notBefore(storedCursor, cursor);
    logger.error("ingest failed", { message, watermark: persistedCursor, pagesFetched });
    try {
      await options.repo.saveWatermark(watermarkBody({
        cursor: persistedCursor,
        now: now().toISOString(),
        status: "error",
        error: message,
        pagesFetched,
        filingsUpserted,
        skipped
      }));
    } catch (saveError) {
      const saveMessage = saveError instanceof Error ? saveError.message : "cursor save failed";
      logger.error("failed to save ingest cursor", { message: saveMessage });
    }
    throw error;
  }
}

async function assignPresidentialIdentity(repo: VoterRepository, candidate: Candidate, filing: Filing, seenPerson: Map<string, string>): Promise<{
  candidate: Candidate;
  filing: Filing;
}> {
  const key = presidentialPersonKey(candidate);
  if (!key) return { candidate, filing };
  const remembered = seenPerson.get(key);
  if (remembered) return retarget(repo, candidate, filing, remembered);
  const existing = await repo.listCandidatesForRace(candidate.raceId);
  const match = existing.filter(row => presidentialPersonKey(row) === key).sort((a, b) => a.candidateId.localeCompare(b.candidateId))[0];
  const keep = match?.candidateId ?? candidate.candidateId;
  seenPerson.set(key, keep);
  if (keep === candidate.candidateId) return { candidate, filing };
  return retarget(repo, candidate, filing, keep);
}

async function retarget(repo: VoterRepository, candidate: Candidate, filing: Filing, candidateId: string): Promise<{
  candidate: Candidate;
  filing: Filing;
}> {
  const existing = await repo.getCandidate(candidateId);
  return {
    candidate: { ...candidate, candidateId, fecCandidateId: existing?.fecCandidateId ?? candidate.fecCandidateId },
    filing: { ...filing, candidateId }
  };
}

function watermarkBody(input: {
  cursor: string | null;
  now: string;
  status: IngestWatermark["lastStatus"];
  error: string | null;
  pagesFetched: number;
  filingsUpserted: number;
  skipped: number;
}): IngestWatermark {
  return {
    source: "fec-efile-form2",
    lastLoadTimestamp: input.cursor,
    lastRunAt: input.now,
    lastStatus: input.status,
    lastError: input.error,
    pagesFetched: input.pagesFetched,
    filingsUpserted: input.filingsUpserted,
    skipped: input.skipped,
    updatedAt: input.now
  };
}

function consoleLogger(): IngestLogger {
  return {
    info: (message, extra) => {
      console.log(JSON.stringify({ level: "info", message, ...extra }));
    },
    error: (message, extra) => {
      console.error(JSON.stringify({ level: "error", message, ...extra }));
    }
  };
}
type IngestLambdaEvent = { maxPages?: number; perPage?: number; resetWatermark?: boolean; minLoadTimestamp?: string | null; };
const dependencies = ingestDependencies(250);

export async function handler(event: IngestLambdaEvent = {}): Promise<IngestSummary> {
  return runIngest({
    ...dependencies(),
    maxPages: event.maxPages ?? numberFromEnv(process.env.INGEST_MAX_PAGES),
    perPage: event.perPage ?? numberFromEnv(process.env.INGEST_PER_PAGE),
    resetWatermark: event.resetWatermark ?? false,
    minLoadTimestamp: event.minLoadTimestamp,
    dryRun: false
  });
}
export type FundingBreakdown = {
  candidateId: string;
  committeeId: string;
  name: string;
  status: "ok" | "no-data";
  cycle: number;
  coverageStart: string | null;
  coverageEnd: string | null;
  receipts: number | null;
  individuals: number | null;
  committees: number | null;
  self: number | null;
  other: number | null;
  disbursements: number | null;
  cash: number | null;
  sourceUrl: string;
  apiUrl: string;
  retrievedAt: string;
};
export type FundingPart = "individuals" | "committees" | "self" | "other";
export const FUNDING_PARTS: ReadonlyArray<{ key: FundingPart; label: string; short: string; className: string; }> = [{ key: "individuals", label: "Individuals", short: "Individuals", className: "s-i" }, { key: "committees", label: "PACs and other committees", short: "PACs", className: "s-c" }, { key: "self", label: "Self-funding", short: "Self", className: "s-s" }, { key: "other", label: "Other (transfers, loans, refunds)", short: "Other", className: "s-o" }];

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function snapshotDay(value: unknown): string | null {
  return typeof value === "string" && value.length >= 10 ? value.slice(0, 10) : null;
}

function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function breakdownFromTotals(input: {
  candidateId: string;
  committeeId: string;
  name: string;
  cycle: number;
  totals: Record<string, unknown> | null;
  retrievedAt: string;
}): FundingBreakdown {
  const { candidateId, committeeId, name, cycle, totals, retrievedAt } = input;
  const base = {
    candidateId,
    committeeId,
    name,
    cycle,
    sourceUrl: `https://www.fec.gov/data/committee/${committeeId}/?cycle=${cycle}`,
    apiUrl: `https://api.open.fec.gov/v1/committee/${committeeId}/totals/?cycle=${cycle}`,
    retrievedAt
  };
  if (!totals) {
    return {
      ...base,
      status: "no-data",
      coverageStart: null,
      coverageEnd: null,
      receipts: null,
      individuals: null,
      committees: null,
      self: null,
      other: null,
      disbursements: null,
      cash: null
    };
  }
  const receipts = num(totals.receipts);
  const individuals = num(totals.individual_contributions);
  const committees = num(totals.other_political_committee_contributions) + num(totals.political_party_committee_contributions);
  const self = num(totals.candidate_contribution) + num(totals.loans_made_by_candidate);
  return {
    ...base,
    status: "ok",
    coverageStart: snapshotDay(totals.coverage_start_date),
    coverageEnd: snapshotDay(totals.coverage_end_date),
    receipts: cents(receipts),
    individuals: cents(individuals),
    committees: cents(committees),
    self: cents(self),
    other: cents(Math.max(0, receipts - individuals - committees - self)),
    disbursements: cents(num(totals.disbursements)),
    cash: totals.last_cash_on_hand_end_period == null ? null : cents(num(totals.last_cash_on_hand_end_period))
  };
}
const ROWS = snapshot.rows as FundingBreakdown[];

export function fundingFor(candidateId: string | null | undefined): FundingBreakdown | null {
  if (!candidateId) return null;
  return ROWS.find(row => row.candidateId === candidateId) ?? null;
}

export function fundingRows(): readonly FundingBreakdown[] {
  return ROWS;
}
type FundingSegment = {
  key: FundingPart;
  label: string;
  short: string;
  className: string;
  amount: number;
  percent: number;
  perMille: number;
};

export function fundingSegments(row: FundingBreakdown | null): FundingSegment[] {
  if (!row || row.status !== "ok" || !row.receipts || row.receipts <= 0) return [];
  const total = (row.individuals ?? 0) + (row.committees ?? 0) + (row.self ?? 0) + (row.other ?? 0);
  if (total <= 0) return [];
  return FUNDING_PARTS.flatMap(part => {
    const amount = row[part.key] ?? 0;
    if (amount <= 0) return [];
    const share = amount / total;
    return [{ ...part, amount, percent: Math.round(share * 100), perMille: Math.max(1, Math.round(share * 1000)) }];
  });
}
type FinanceContext = {
  raceId: string | null;
  name: string | null;
  committeeId: string | null;
  committeeName: string | null;
  updatedAt: string;
};

export function mapCandidateCycleTotal(row: Record<string, unknown>, context: FinanceContext): FinanceDirect | null {
  const candidateId = text(row.candidate_id);
  const cycle = year(row.cycle);
  if (!candidateId || cycle == null) return null;
  const image = text(row.last_beginning_image_number);
  const filing = fecImagePdf(image);
  return {
    scope: "cycle",
    candidateId,
    raceId: context.raceId,
    name: context.name,
    committeeId: context.committeeId,
    committeeName: context.committeeName,
    cycle,
    receipts: money(row.receipts),
    disbursements: money(row.disbursements),
    cashOnHand: money(row.last_cash_on_hand_end_period) ?? money(row.cash_on_hand_end_period),
    debts: money(row.last_debts_owed_by_committee) ?? money(row.debts_owed_by_committee),
    coverageStart: day(row.coverage_start_date),
    coverageEnd: day(row.coverage_end_date),
    fileNumber: null,
    sourceUrl: filing ?? candidateTotalsUrl(candidateId, cycle),
    sourceLabel: filing ? "FEC filing" : "FEC candidate totals",
    updatedAt: context.updatedAt
  };
}

export function mapCommitteeReport(row: Record<string, unknown>, context: FinanceContext & { candidateId: string; }): FinanceDirect | null {
  if (row.most_recent === false) return null;
  const cycle = year(row.cycle);
  const committeeId = text(row.committee_id) ?? context.committeeId;
  if (cycle == null || !committeeId) return null;
  const coverageEnd = day(row.coverage_end_date);
  const fileNumber = text(row.file_number) ?? (typeof row.file_number === "number" ? String(row.file_number) : null);
  const pdf = https(row.pdf_url);
  return {
    scope: "period",
    candidateId: context.candidateId,
    raceId: context.raceId,
    name: context.name,
    committeeId,
    committeeName: text(row.committee_name) ?? context.committeeName,
    cycle,
    receipts: money(row.total_receipts_period),
    disbursements: money(row.total_disbursements_period),
    cashOnHand: money(row.cash_on_hand_end_period),
    debts: money(row.debts_owed_by_committee),
    coverageStart: day(row.coverage_start_date),
    coverageEnd,
    fileNumber,
    receiptDate: day(row.receipt_date) ?? day(row.filing_date),
    sourceUrl: pdf,
    sourceLabel: pdf ? "FEC committee report" : "FEC candidate totals",
    updatedAt: context.updatedAt
  };
}

export function mapScheduleEByCandidate(row: Record<string, unknown>, context: {
  raceId: string | null;
  candidateName: string | null;
  updatedAt: string;
}): FinanceOutside | null {
  const candidateId = text(row.candidate_id);
  const committeeId = text(row.committee_id);
  const cycle = year(row.cycle);
  const total = money(row.total);
  const support = row.support_oppose_indicator === "S" ? "support" : row.support_oppose_indicator === "O" ? "oppose" : null;
  if (!candidateId || !committeeId || cycle == null || total == null || !support) return null;
  return {
    candidateId,
    raceId: context.raceId,
    candidateName: context.candidateName,
    committeeId,
    committeeName: text(row.committee_name),
    support,
    cycle,
    total,
    count: typeof row.count === "number" && Number.isFinite(row.count) ? row.count : null,
    sourceUrl: scheduleEUrl({ candidateId, committeeId, cycle, support }),
    sourceLabel: "FEC independent expenditures",
    updatedAt: context.updatedAt
  };
}

function principalCommittee(rows: Record<string, unknown>[]): { committeeId: string; committeeName: string | null; } | null {
  const principal = rows.find(row => row.designation === "P" || row.committee_designation === "P");
  const chosen = principal ?? rows[0];
  if (!chosen) return null;
  const committeeId = text(chosen.committee_id);
  if (!committeeId) return null;
  return { committeeId, committeeName: text(chosen.name) ?? text(chosen.committee_name) };
}

function text(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function year(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(parsed) || parsed < 1980 || parsed > 2100) return null;
  return parsed;
}

function day(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 10) return null;
  const text = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function https(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("https://")) return null;
  return value;
}
type TotalsIngestSummary = {
  startedAt: string;
  finishedAt: string;
  candidatesSeen: number;
  directUpserted: number;
  periodsUpserted: number;
  outsideUpserted: number;
  skipped: number;
  status: "success" | "partial" | "error" | "rate_limited";
  error: string | null;
  httpStatus: number | null;
  retryAfterMs: number | null;
  cursorCycle: number | null;
  cursorCandidateId: string | null;
};
type WorkItem = { cycle: number; fecId: string; raceId: string; name: string; state: string; };
type TotalsClient = Pick<FecClient, "getCandidateTotals" | "getCandidateCommittees" | "getScheduleEByCandidate" | "iterateCommitteeReports"> & {
  iterateCandidateTotals?: FecClient["iterateCandidateTotals"];
};

export async function runTotalsIngest(options: {
  repo: VoterRepository;
  fec: TotalsClient;
  cycles: number[];
  states?: ReadonlySet<string>;
  now?: () => Date;
  shouldContinue?: () => boolean;
}): Promise<TotalsIngestSummary> {
  const now = options.now ?? (() => new Date());
  const shouldContinue = options.shouldContinue ?? (() => true);
  const startedAt = now().toISOString();
  let candidatesSeen = 0;
  let directUpserted = 0;
  let periodsUpserted = 0;
  let outsideUpserted = 0;
  let skipped = 0;
  const prior = await options.repo.getTotalsWatermark();
  const resume = prior?.lastStatus === "partial" || prior?.lastStatus === "error" || prior?.lastStatus === "rate_limited";
  let cursorCycle = resume ? prior?.cursorCycle ?? null : null;
  let cursorCandidateId = resume ? prior?.cursorCandidateId ?? null : null;
  const save = async (status: TotalsIngestSummary["status"], error: string | null, httpStatus: number | null = null, retryAfterMs: number | null = null) => {
    const updatedAt = now().toISOString();
    const keepCursor = status !== "success";
    await options.repo.saveTotalsWatermark(watermark({
      updatedAt,
      status,
      error,
      httpStatus,
      retryAfterMs,
      candidatesSeen,
      directUpserted,
      periodsUpserted,
      outsideUpserted,
      cursorCycle: keepCursor ? cursorCycle : null,
      cursorCandidateId: keepCursor ? cursorCandidateId : null
    }));
    return {
      startedAt,
      finishedAt: updatedAt,
      candidatesSeen,
      directUpserted,
      periodsUpserted,
      outsideUpserted,
      skipped,
      status,
      error,
      httpStatus,
      retryAfterMs,
      cursorCycle: keepCursor ? cursorCycle : null,
      cursorCandidateId: keepCursor ? cursorCandidateId : null
    };
  };
  try {
    const work = await listWork(options.repo, options.cycles, options.states);
    const listedTotals = await listedTotalsByCandidate(options.fec, work);
    const result = await defineIngest({
      pages: work.filter(item => !isAtOrBeforeCursor(item, cursorCycle, cursorCandidateId)),
      shouldContinue,
      rows: item => [item],
      async writeBatch([item]) {
        candidatesSeen += 1;
        const updatedAt = now().toISOString();
        const committees = await options.fec.getCandidateCommittees(item.fecId, item.cycle);
        const principal = principalCommittee(committees);
        const listedKey = `${item.cycle}#${item.fecId}`;
        const totals = listedTotals ? listedTotals.get(listedKey) ?? null : await options.fec.getCandidateTotals(item.fecId, item.cycle);
        if (totals) {
          const direct = mapCandidateCycleTotal(totals, {
            raceId: item.raceId,
            name: item.name,
            committeeId: principal?.committeeId ?? null,
            committeeName: principal?.committeeName ?? null,
            updatedAt
          });
          if (direct) {
            await options.repo.upsertFinanceDirect(direct);
            directUpserted += 1;
          } else skipped += 1;
        }
        if (principal) {
          for await (const page of options.fec.iterateCommitteeReports(principal.committeeId, item.cycle)) {
            for (const report of page) {
              const period = mapCommitteeReport(report, {
                candidateId: item.fecId,
                raceId: item.raceId,
                name: item.name,
                committeeId: principal.committeeId,
                committeeName: principal.committeeName,
                updatedAt
              });
              if (!period) continue;
              await options.repo.upsertFinanceDirect(period);
              periodsUpserted += 1;
            }
          }
        }
        const outsideRows = await options.fec.getScheduleEByCandidate(item.fecId, item.cycle);
        for (const row of outsideRows) {
          const outside = mapScheduleEByCandidate(row, { raceId: item.raceId, candidateName: item.name, updatedAt });
          if (!outside) {
            skipped += 1;
            continue;
          }
          await options.repo.upsertFinanceOutside(outside);
          outsideUpserted += 1;
        }
      },
      async checkpoint(item) {
        cursorCycle = item.cycle;
        cursorCandidateId = item.fecId;
      }
    });
    if (result.partial) return save("partial", "Stopped with time reserved so the next run can continue.");
    return save("success", null);
  } catch (error) {
    const fec = error instanceof FecApiError ? error : null;
    if (fec) {
      console.error("fec totals request failed", { status: fec.status, retryAfterMs: fec.retryAfterMs });
    }
    const httpStatus = fec?.status ?? null;
    const retryAfterMs = fec?.retryAfterMs ?? null;
    const message = fec ? `FecApiError HTTP ${fec.status}${retryAfterMs != null ? ` retry-after ${retryAfterMs}ms` : ""}` : error instanceof Error ? error.name : "Error";
    if (fec?.status === 429 && retryAfterMs != null && retryAfterMs > 0 && retryAfterMs <= 60_000 && shouldContinue()) {
      await delay(retryAfterMs);
    }
    const status = fec?.status === 429 ? "rate_limited" : "error";
    try {
      return await save(status, message, httpStatus, retryAfterMs);
    } catch {
      return {
        startedAt,
        finishedAt: now().toISOString(),
        candidatesSeen,
        directUpserted,
        periodsUpserted,
        outsideUpserted,
        skipped,
        status,
        error: message,
        httpStatus,
        retryAfterMs,
        cursorCycle,
        cursorCandidateId
      };
    }
  }
}

async function listWork(repo: VoterRepository, cycles: number[], states?: ReadonlySet<string>): Promise<WorkItem[]> {
  const work: WorkItem[] = [];
  const seen = new Set<string>();
  for (const cycle of [...cycles].sort((a, b) => a - b)) {
    const races = await repo.listRacesByCycle(cycle);
    for (const race of races) {
      if (race.cycle !== cycle || !includesCandidateState(states, race.state)) continue;
      const candidates = await repo.listCandidatesForRace(race.raceId);
      for (const candidate of candidates) {
        const fecId = candidate.fecCandidateId;
        if (!fecId) continue;
        const key = `${cycle}#${fecId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        work.push({ cycle, fecId, raceId: candidate.raceId, name: candidate.displayName, state: race.state ?? "" });
      }
    }
  }
  work.sort((a, b) => a.cycle - b.cycle || a.fecId.localeCompare(b.fecId));
  return work;
}

async function listedTotalsByCandidate(fec: TotalsClient, work: readonly WorkItem[]): Promise<Map<string, Record<string, unknown> | null> | null> {
  if (!fec.iterateCandidateTotals) return null;
  const totals = new Map<string, Record<string, unknown> | null>();
  const groups = new Set(work.map(item => `${item.cycle}#${item.state}`));
  for (const group of groups) {
    const [cycleText, state] = group.split("#");
    if (!state) continue;
    const cycle = Number(cycleText);
    for await (const page of fec.iterateCandidateTotals({ cycle, state: state ?? "" })) {
      for (const row of page) {
        const id = typeof row.candidate_id === "string" ? row.candidate_id : "";
        if (id) totals.set(`${cycle}#${id}`, row);
      }
    }
  }
  for (const item of work) {
    const key = `${item.cycle}#${item.fecId}`;
    if (!totals.has(key)) totals.set(key, null);
  }
  return totals;
}

function isAtOrBeforeCursor(item: WorkItem, cycle: number | null, candidateId: string | null): boolean {
  if (cycle == null || !candidateId) return false;
  if (item.cycle < cycle) return true;
  if (item.cycle === cycle && item.fecId <= candidateId) return true;
  return false;
}

function watermark(input: {
  updatedAt: string;
  status: TotalsWatermark["lastStatus"];
  error: string | null;
  httpStatus: number | null;
  retryAfterMs: number | null;
  candidatesSeen: number;
  directUpserted: number;
  periodsUpserted: number;
  outsideUpserted: number;
  cursorCycle: number | null;
  cursorCandidateId: string | null;
}): TotalsWatermark {
  return {
    source: "fec-totals",
    lastRunAt: input.updatedAt,
    lastStatus: input.status,
    lastError: input.error,
    httpStatus: input.httpStatus,
    retryAfterMs: input.retryAfterMs,
    candidatesSeen: input.candidatesSeen,
    directUpserted: input.directUpserted,
    periodsUpserted: input.periodsUpserted,
    outsideUpserted: input.outsideUpserted,
    cursorCycle: input.cursorCycle,
    cursorCandidateId: input.cursorCandidateId,
    updatedAt: input.updatedAt
  };
}
const TOTALS_TIME_RESERVE_MS = 60_000;
type LambdaContext = {
  getRemainingTimeInMillis?: () => number;
};
const totalsDependencies = ingestDependencies(0);

export async function totalsHandler(event: unknown = {}, context?: LambdaContext): Promise<TotalsIngestSummary> {
  void event;
  return runTotalsIngest({
    ...totalsDependencies(),
    cycles: cyclesFromEnv(),
    shouldContinue: () => remainingMs(context, TOTALS_TIME_RESERVE_MS + 1) > TOTALS_TIME_RESERVE_MS
  });
}
