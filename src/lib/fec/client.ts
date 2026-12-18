import type { FecForm2Filing, FecForm2Page, FecForm2Query } from "./types";

export const FEC_API_BASE_URL = "https://api.open.fec.gov/v1";
export const FORM2_PATH = "/efile/form2/";

export const MAX_PAGES_SAFETY = 500;

const MAX_ATTEMPTS = 5;
const MAX_BACKOFF_MS = 120_000;

export class FecApiError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  readonly retryAfterMs: number | null;

  constructor(message: string, status: number, retryable: boolean, retryAfterMs: number | null = null) {
    super(message);
    this.name = "FecApiError";
    this.status = status;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

export type FecClientOptions = {
  apiKey: string;
  baseUrl?: string;
  minDelayMs?: number;
  hourlyLimit?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
};

export type FetchedForm2Page = {
  page: number;
  pages: number;
  perPage: number;
  results: FecForm2Filing[];
};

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
      throw new FecApiError(
        "Set FEC_API_KEY. OpenFEC requires an api.data.gov key. DEMO_KEY is the public demo key and shares a very small hourly limit. A free key is at https://api.data.gov/signup/.",
        0,
        false,
      );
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

  async *iterateForm2(
    query: FecForm2Query & { maxPages?: number } = {},
  ): AsyncGenerator<FetchedForm2Page> {
    const perPage = clampPerPage(query.perPage);
    const maxPages = Math.min(query.maxPages ?? MAX_PAGES_SAFETY, MAX_PAGES_SAFETY);
    let page = 1;
    let yielded = 0;

    while (yielded < maxPages) {
      const body = await this.getForm2Page({ ...query, page, perPage });
      const results = Array.isArray(body.results) ? body.results : [];
      if (results.length === 0) return;

      const pages =
        typeof body.pagination?.pages === "number" ? body.pagination.pages : page;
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
    return (await this.fetchJson(url)) as FecForm2Page;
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
      url.searchParams.set(
        "min_load_timestamp",
        fecLoadDate(query.minLoadTimestamp),
      );
    }
    return url;
  }

  async *iterateCandidateTotals(query: { cycle: number; state: string; maxPages?: number }): AsyncGenerator<Record<string, unknown>[]> {
    const cap = Math.min(Math.max(query.maxPages ?? 20, 1), 20);
    for (let page = 1; page <= cap; page += 1) {
      const url = this.endpoint("/candidates/totals/", {
        cycle: String(query.cycle),
        state: query.state,
        per_page: "100",
        page: String(page),
        sort: "candidate_id",
      });
      const body = await this.fetchJson(url);
      const results = asRecords(body.results);
      if (results.length === 0) return;
      yield results;
      const pages = typeof body.pagination?.pages === "number" ? body.pagination.pages : page;
      if (page >= pages) return;
    }
  }

  async getCandidateTotals(candidateId: string, cycle: number): Promise<Record<string, unknown> | null> {
    const url = this.endpoint(`/candidate/${encodeURIComponent(candidateId)}/totals/`, {
      cycle: String(cycle),
    });
    const results = await this.getResults(url);
    return results[0] ?? null;
  }

  async getCommitteeTotals(committeeId: string, cycle: number): Promise<Record<string, unknown> | null> {
    const url = this.endpoint(`/committee/${encodeURIComponent(committeeId)}/totals/`, {
      cycle: String(cycle),
    });
    const results = await this.getResults(url);
    return results[0] ?? null;
  }

  async getCandidateCommittees(candidateId: string, cycle: number): Promise<Record<string, unknown>[]> {
    const url = this.endpoint(`/candidate/${encodeURIComponent(candidateId)}/committees/`, {
      cycle: String(cycle),
      per_page: "20",
    });
    return this.getResults(url);
  }

  async getScheduleEByCandidate(candidateId: string, cycle: number): Promise<Record<string, unknown>[]> {
    const url = this.endpoint("/schedules/schedule_e/by_candidate/", {
      candidate_id: candidateId,
      cycle: String(cycle),
      per_page: "100",
    });
    return this.getResults(url);
  }

  async *iterateCommitteeReports(
    committeeId: string,
    cycle: number,
    maxPages = 5,
  ): AsyncGenerator<Record<string, unknown>[]> {
    const cap = Math.min(Math.max(maxPages, 1), 5);
    for (let page = 1; page <= cap; page += 1) {
      const url = this.endpoint(`/committee/${encodeURIComponent(committeeId)}/reports/`, {
        cycle: String(cycle),
        per_page: "100",
        page: String(page),
        sort: "-coverage_end_date",
      });
      const body = await this.fetchJson(url);
      const results = asRecords(body.results);
      if (results.length === 0) return;
      yield results;
      const pages = typeof body.pagination?.pages === "number" ? body.pagination.pages : page;
      if (page >= pages) return;
      if (this.minDelayMs > 0) await this.sleepImpl(this.minDelayMs);
    }
  }

  private endpoint(path: string, params: Record<string, string>): URL {
    const url = new URL(`${this.baseUrl}${path}`);
    url.searchParams.set("api_key", this.apiKey);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url;
  }

  private async getResults(url: URL): Promise<Record<string, unknown>[]> {
    const body = await this.fetchJson(url);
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
      throw new FecApiError(
        `FEC hourly limit of ${this.hourlyLimit} reached. Set FEC_HOURLY_LIMIT after FEC raises the key.`,
        429,
        true,
        retryAfterMs,
      );
    }
    if (this.lastCallAt != null && this.paceMs > 0) {
      const wait = this.lastCallAt + this.paceMs - now;
      if (wait > 0) await this.sleepImpl(wait);
    }
    this.lastCallAt = this.now();
    this.callsInWindow += 1;
  }

  private async fetchJson(url: URL): Promise<{
    results?: unknown[];
    pagination?: { pages?: number };
  }> {
    await this.pace();
    const path = `${url.pathname}${redactQuery(url)}`;

    let lastRetryAfter: number | null = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      let response: Response;
      try {
        response = await this.fetchImpl(url, {
          headers: {
            accept: "application/json",
            "user-agent": "candate-voter-ingest/0.1",
          },
        });
      } catch {
        if (attempt === MAX_ATTEMPTS - 1) {
          throw new FecApiError(
            `FEC request failed before a response (${path})`,
            0,
            true,
          );
        }
        await this.sleepImpl(this.backoffMs(attempt, null));
        continue;
      }

      if (response.ok) {
        return (await response.json()) as { results?: unknown[]; pagination?: { pages?: number } };
      }

      const detail = await readErrorDetail(response);
      const retryable = response.status === 429 || response.status >= 500;
      lastRetryAfter = retryAfterMs(response.headers.get("retry-after"), this.now());
      if (!retryable || attempt === MAX_ATTEMPTS - 1) {
        throw new FecApiError(
          `FEC request failed with HTTP ${response.status} (${path})${detail}`,
          response.status,
          retryable,
          lastRetryAfter,
        );
      }

      const wait = this.backoffMs(attempt, lastRetryAfter);
      if (wait > MAX_BACKOFF_MS) {
        throw new FecApiError(
          `FEC rate limit window is longer than ${MAX_BACKOFF_MS / 1000}s (HTTP ${response.status}, ${path}). The ingest cursor is saved; run again after the window resets.`,
          response.status,
          true,
          lastRetryAfter,
        );
      }
      await this.sleepImpl(wait);
    }

    throw new FecApiError(`FEC request failed (${path})`, 0, true);
  }

  private backoffMs(attempt: number, retryAfter: number | null): number {
    const exponential = Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt);
    const base = retryAfter == null ? exponential : Math.max(retryAfter, 0);
    const jitter = Math.floor(this.random() * 250);
    return base + jitter;
  }
}

export const DEFAULT_FEC_HOURLY_LIMIT = 900;

export function fecHourlyLimitFromEnv(
  env: Record<string, string | undefined> = process.env,
): number {
  const parsed = Number(env.FEC_HOURLY_LIMIT?.trim() || NaN);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_FEC_HOURLY_LIMIT;
}

export function fecApiKeyFromEnv(
  env: Record<string, string | undefined> = process.env,
): string {
  const key = env.FEC_API_KEY?.trim() ?? "";
  if (!key) {
    throw new FecApiError(
      "Set FEC_API_KEY. OpenFEC requires an api.data.gov key. DEMO_KEY is the public demo key and shares a very small hourly limit. A free key is at https://api.data.gov/signup/.",
      0,
      false,
    );
  }
  return key;
}

function clampPerPage(value: number | undefined): number {
  if (value == null || !Number.isFinite(value)) return 100;
  return Math.min(100, Math.max(1, Math.floor(value)));
}

export function fecLoadDate(timestamp: string): string {
  const date = timestamp.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new FecApiError(
      "min_load_timestamp must start with YYYY-MM-DD",
      0,
      false,
    );
  }
  return date;
}

async function readErrorDetail(response: Response): Promise<string> {
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as { message?: unknown };
    if (typeof parsed.message !== "string") return "";
    const message = parsed.message.replace(/\s+/g, " ").trim().slice(0, 300);
    return message ? `: ${message}` : "";
  } catch {
    return "";
  }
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

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
