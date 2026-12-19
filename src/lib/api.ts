import {
  createDynamoRepository,
  logReadError,
  readRacePartition,
  readWatermark,
  trustedClientAddress,
  type RateLimiter,
  type StoredCorrection,
  type VoterRepository,
  addCheck,
  brandObjectKey,
  filterRaces,
  getSiteCopy,
  loadCandidateFilings,
  loadCycleRaces,
  loadPublicCandidate,
  loadStoredRaces,
  loadSiteCopy, readBrandObject, createCorrectionLimits, mediaBucketName,
  parseCheckId,
  parseCheckNote,
  parseCheckTarget,
  parseCorrectionStatus,
  presignBrandUpload,
  saveSiteCopy,
  storedCycle
} from "./store";
import { ZipLookupError, censusZipDistricts, type ZipDistrictHit } from "./geo";
import { PRODUCTION_ORIGIN, timingSafeStringEqual } from "./auth";
import { normalizeRegionId } from "./region";
import { randomUUID } from "node:crypto";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import {
  isResourceId,
  normalizeZip,
  type CandidateResponse,
  type FilingsResponse,
  type FreshnessResponse,
  type Preferences,
  type RaceListResponse,
  type RaceResponse,
  type ZipLookupResponse,
  versioned,
  HOUSE_SEATS,
  cyclesFromEnv,
  filingScope,
  houseCoverageForRaces,
  isPostalState,
  loadPublicCandidates,
  loadVisibleRace,
  parseCycle,
  raceCandidates,
  raceMatchesCycle,
  signalRace,
  type FederalOffice,
  type IngestWatermark,
  type Race,
  withCrossContestFilings,
  ZIP_LOOKUP_TIMEOUT_MS,
  parseZipLookup,
  type ZipLookupResult
} from "./model";
import { readFileSync } from "node:fs";
import { buildRaceId } from "./finance";
import {
  adminActor,
  alertsTopic,
  canDispatch,
  changeFollow,
  cognitoFailure,
  cognitoSettings,
  confirmSignUp,
  isAdmin, endSession, currentUser,
  dispatchAlerts,
  getNewsFeed as readNewsFeed,
  getPreferences,
  kyPlace,
  listFollows,
  normalizeEmail,
  notConfigured,
  passwordError,
  saveNewsFeed,
  savePreferences,
  setEmailAlerts,
  setSessionCookies,
  signIn,
  signUp,
  type NewsFeed,
  validIssues
} from "./auth";
import {
  COPY_FIELDS,
  FOLLOW_LIMIT_MESSAGE,
  MAX_MEDIA_BYTES,
  NEWS_CATEGORIES,
  isBrandKey,
  parseMediaSlot,
  readCopyField,
  type SiteCopy,
  withBasePath,
  readErrorDetail
} from "./site";
export type ApiRepository = Pick<VoterRepository, "listRacesByCycle" | "getRace" | "listCandidatesForRace" | "getCandidate" | "listFilingsForCandidate" | "getWatermark">;
export type ApiDeps = {
  env: Record<string, string | undefined>;
  now?: Date;
  repository: () => ApiRepository;
  lookupZip?: (zip: string) => Promise<ZipDistrictHit | null>;
};

export function liveApiDeps(env: Record<string, string | undefined> = process.env): ApiDeps {
  return {
    env,
    repository: () => {
      const repo = createDynamoRepository();
      return {
        listRacesByCycle: readRacePartition,
        getRace: repo.getRace.bind(repo),
        listCandidatesForRace: repo.listCandidatesForRace.bind(repo),
        getCandidate: repo.getCandidate.bind(repo),
        listFilingsForCandidate: repo.listFilingsForCandidate.bind(repo),
        getWatermark: readWatermark
      };
    }
  };
}
const BEARER = /^Bearer\s+(\S+)$/i;

export { PRODUCTION_ORIGIN, timingSafeStringEqual };
let warnedMissingKey = false;

function warnMissingKey(): void {
  if (warnedMissingKey) return;
  warnedMissingKey = true;
  console.error("CANDATE_API_KEY is not set; refusing /api/v1 requests.");
}

function authorizeApiRequest(request: Request, env: Record<string, string | undefined>): boolean {
  const expected = env.CANDATE_API_KEY?.trim() ?? "";
  if (!expected) {
    warnMissingKey();
    return false;
  }
  const authorization = request.headers.get("authorization");
  const apiKeyHeader = request.headers.get("x-api-key");
  if (authorization == null && apiKeyHeader == null) return false;
  const presented: string[] = [];
  if (authorization != null) {
    const match = BEARER.exec(authorization.trim());
    const token = match?.[1];
    if (!token) return false;
    presented.push(token);
  }
  if (apiKeyHeader != null) {
    const value = apiKeyHeader.trim();
    if (!value) return false;
    presented.push(value);
  }
  let ok = presented.length > 0;
  for (const value of presented) {
    const match = timingSafeStringEqual(value, expected);
    ok = ok && match;
  }
  return ok;
}
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } as const;

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } });
}

export function unauthorized(): Response {
  return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...JSON_HEADERS, "WWW-Authenticate": 'Bearer realm="candate"' } });
}

function rejectUnauthorized(request: Request, env: Record<string, string | undefined>): Response | null {
  if (authorizeApiRequest(request, env)) return null;
  return unauthorized();
}

export async function readObject(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return null;
  const data: unknown = await request.json().catch(() => null);
  return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : null;
}
type Identity = { sub: string; };
type Access = { auth: "public" | "apiKey"; } | {
  auth: "user" | "admin";
  authorize: (request: Request) => Promise<Identity | null>;
};
type Context<Q> = { deps: ApiDeps; query: Q; user: Identity | null; body: Record<string, unknown> | null; };
type Route<Q> = Access & {
  operation: string;
  parse: (url: URL, deps: ApiDeps) => { ok: true; query: Q; } | { ok: false; message: string; };
  invalid?: (message: string) => Response;
  body?: boolean;
  rateLimit?: (request: Request) => Response | null | Promise<Response | null>;
  cache?: string;
  run: (context: Context<Q>) => Promise<unknown>;
};

export function defineRoute<Q>(route: Route<Q>) {
  return async (request: Request, deps: ApiDeps): Promise<Response> => {
    try {
      let user = null;
      if (route.auth === "apiKey") {
        const denied = rejectUnauthorized(request, deps.env);
        if (denied) return denied;
      } else if ("authorize" in route) {
        user = await route.authorize(request);
        if (!user) return unauthorized();
      }
      const limited = await route.rateLimit?.(request);
      if (limited) return limited;
      const parsed = route.parse(new URL(request.url), deps);
      if (!parsed.ok) {
        return route.invalid?.(parsed.message) ?? json({ error: "bad_request", message: parsed.message }, 400);
      }
      const body = route.body ? await readObject(request) : null;
      const result = await route.run({ deps, query: parsed.query, user, body });
      if (result instanceof Response) return result;
      return json(result, 200, route.cache ? { "Cache-Control": route.cache } : {});
    } catch (error) {
      if (route.auth === "apiKey" || route.auth === "user") logReadError(route.operation, error);
      return json({ error: "unavailable" }, 503);
    }
  };
}

export function liveRoute(handler: (request: Request, deps: ApiDeps) => Promise<Response>) {
  return (request: Request) => handler(request, liveApiDeps());
}

export function liveResource<K extends string>(key: K, handler: (request: Request, id: string, deps: ApiDeps) => Promise<Response>) {
  return async (request: Request, context: { params: Promise<Record<K, string>>; }) => {
    const params = await context.params;
    return handler(request, params[key], liveApiDeps());
  };
}
const HOST = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

export function originFromHost(input: { host: string | null; proto: string | null; }): string {
  const host = input.host?.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!HOST.test(host)) return PRODUCTION_ORIGIN;
  const forwarded = input.proto?.split(",")[0]?.trim().toLowerCase() ?? "";
  const proto = forwarded === "http" || forwarded === "https" ? forwarded : host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
  return `${proto}://${host}`;
}

export function originFromRequest(request: Request): string {
  const url = new URL(request.url);
  return originFromHost({
    host: request.headers.get("x-forwarded-host") ?? url.host,
    proto: request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "")
  });
}
const verifiers = new Map<string, ReturnType<typeof CognitoJwtVerifier.create>>();

async function bearerUser(token: string): Promise<{ sub: string; } | null> {
  const settings = cognitoSettings();
  if (!settings) return null;
  try {
    const key = `${settings.userPoolId}:${settings.clientId}`;
    let verifier = verifiers.get(key);
    if (!verifier) {
      verifier = CognitoJwtVerifier.create({ userPoolId: settings.userPoolId, clientId: settings.clientId, tokenUse: null });
      verifiers.set(key, verifier);
    }
    const claims = await verifier.verify(token);
    return claims.sub && (claims.token_use === "access" || claims.token_use === "id") ? { sub: claims.sub } : null;
  } catch {
    return null;
  }
}

export async function meUser(request: Request, readCookie = currentUser, verifyBearer = bearerUser) {
  const auth = request.headers.get("authorization");
  if (auth !== null) {
    const match = /^Bearer (\S+)$/i.exec(auth);
    return match ? verifyBearer(match[1]) : null;
  }
  if (request.method !== "GET" && request.headers.get("origin") !== originFromRequest(request)) return null;
  return readCookie();
}
type Action = (sub: string, body: Record<string, unknown> | null) => Promise<object>;

export function accountRoute(operation: string, action: Action, requiresBody = false, authorize = meUser) {
  return liveRoute(defineRoute({
    auth: "user",
    authorize,
    operation,
    body: requiresBody,
    parse: () => ({ ok: true, query: null }),
    async run({ user, body }) {
      if (!user) return unauthorized();
      if (requiresBody && !body) return json({ error: "bad_request" }, 400);
      const result = await action(user.sub, body);
      return result instanceof Response ? result : versioned(result);
    }
  }));
}

export function llmsText(input: { origin: string; basePath: string; }): string {
  const root = `${input.origin}${input.basePath}`;
  return `# THE VOTE

> Nonpartisan federal election records for President, Senate, and House, stored from FEC Form 2 electronic filings only (not a full ballot). Read-only JSON with source links and timestamps. Party is the filing code plus a readable label (\`partyCode\`, \`partyLabel\`). The same normalized name on a race is one display row; \`multiFilingNote\` and \`alternateFilings\` list the other FEC ids and parties. \`filings\`, \`writeIn\`, and \`multiFiling\` list the same person across contests and are not used to hide a row. Identical Form 2 rows are collapsed before the response. \`year\` is an alias of \`cycle\`. A race id year that disagrees with the requested year is omitted. Empty stubs set \`hasCandidates\` to false and are not filings. Presidential general elections are years divisible by 4. A presidential race stored for a midterm such as 2026 is an early or out-of-cycle filing, not the general election. Even-year race lists (index and \`state\` filter) include every apportioned House district and a Senate race when that class is up, including contests with no filing (\`empty: true\`, detail \`candidates: []\`). At-large district \`00\` is only for single-seat states (AK, DE, ND, SD, VT, WY). Multi-seat states do not emit \`00\`; Texas is \`01\` through \`38\` and never \`2026-house-TX-00\`. Off-cycle Senate seats are not invented. \`districtsWithFilings\` counts stored filings only; \`districtsTotal\` matches the House rows. Race list and race detail expose top-level \`refreshedAt\` (ISO-8601, same value as \`coverage.refreshedAt\`) for the page-level data-refreshed banner. Freshness includes the same \`refreshedAt\`. The API has no scores, rankings, endorsements, or voting advice, and it has no write methods. POST /api/chat is a same-origin browser route and does not use the API key. \`mode\` is \`factual\` or \`alignment\`. Alignment is only for an explicit viewpoint question, cites stored filings, and does not say who to vote for. Other agents call /api/v1 with a key.

## Docs

- [Sources](${root}/sources): sources and coverage
- [OpenAPI](${root}/openapi.yaml): OpenAPI 3.0 description of \`/api/v1\`

## API

Send the key as \`Authorization: Bearer YOUR_API_KEY\` or \`X-Api-Key: YOUR_API_KEY\`. YOUR_API_KEY is a placeholder. HTML pages, including /openapi.yaml, and /llms.txt, do not require a key.

- GET ${root}/api/v1/races
- GET ${root}/api/v1/races/{raceId}
- GET ${root}/api/v1/candidates/{candidateId}
- GET ${root}/api/v1/candidates/{candidateId}/filings
- GET ${root}/api/v1/freshness
- GET ${root}/api/v1/lookup/zip?zip=40502&year=2026 (cycle is an alias of year; unknown ZIP is 404 \`{error,message,code:zip_not_found}\`; a non-5-digit ZIP is 400 \`code:invalid_zip\`; Census cannot run past 7 seconds)
- POST ${root}/api/chat (browser JSON, no API key, buffered response)

## House district map join

Cycle 2026 in-state House district maps join Frontend static Census CB/TIGER (119th / post-2020) GeoJSON to race ids from \`GET /api/v1/races\`. This API does not expose district geometry and has no \`GET /api/v1/geo\` route. \`raceId\` is \`{cycle}-house-{ST}-{DD}\` (for example \`2026-house-KY-01\`). District codes are zero-padded \`01\` through \`NN\`, matching \`HOUSE_SEATS\` and empty stubs. A single-seat state uses district \`00\` (for example \`2026-house-WY-00\`), not district \`AL\` and not \`01\`. State \`AL\` is Alabama and still uses \`01\` through \`07\`. Scope is the 50 states and 435 House seats. The race list has no DC, Puerto Rico, or territory House stubs. Filings and empty contests come from the race (\`empty: true\`, candidates). The GeoJSON is geometry only. Senate races and a state outline are not part of this Phase A join. ZIP lookup district codes already use the same \`00\` and zero-pad convention. A territory ZIP can still resolve; it is not a House stub on the race list.
`;
}

export function openApiDocument(serverUrl: string): string {
  return readFileSync(process.cwd() + "/src/data/openapi.yaml", "utf8").replace("__SERVER_URL__", () => serverUrl);
}
type Parsed<T> = { ok: true; value: T; } | { ok: false; message: string; };

function queryFields<K extends string>(url: URL, keys: K[], trim = false): Parsed<Record<K, string | null>> {
  const fields = {} as Record<K, string | null>;
  for (const key of keys) {
    const values = url.searchParams.getAll(key);
    if (values.length > 1) return {
      ok: false,
      message: `${key} must be a single value`
    };
    fields[key] = trim ? values[0]?.trim() || null : values[0] ?? null;
  }
  return { ok: true, value: fields };
}

function queryYear(fields: Record<"year" | "cycle", string | null>, first: "year" | "cycle"): Parsed<number | null> {
  let selected: number | null = null;
  for (const key of [first, first === "year" ? "cycle" : "year"] as const) {
    const value = fields[key];
    if (value == null) continue;
    const year = parseCycle(value);
    if (year == null) return {
      ok: false,
      message: `${key} must be an integer from 1980 to 2100`
    };
    if (selected != null && selected !== year) return { ok: false, message: "year and cycle must match" };
    selected = year;
  }
  return { ok: true, value: selected };
}
export type RaceListQuery = { cycles: number[]; state: string | null; office: FederalOffice | null; limit: number; cursor: string | null; };
type RaceQueryResult = { ok: true; query: RaceListQuery; } | { ok: false; message: string; };

export function parseRaceListQuery(url: URL, env: Record<string, string | undefined>, now: Date = new Date()): RaceQueryResult {
  const parsed = queryFields(url, ["cycle", "year", "state", "office", "limit", "cursor"]);
  if (!parsed.ok) return parsed;
  const year = queryYear(parsed.value, "cycle");
  if (!year.ok) return year;
  const cycles = year.value == null ? cyclesFromEnv(env, now) : [year.value];
  const state = parsed.value.state?.trim().toUpperCase() ?? null;
  if (state != null && !isPostalState(state)) {
    return { ok: false, message: "state must be a two-letter postal code" };
  }
  const office = parsed.value.office?.trim().toLowerCase() ?? null;
  if (office != null && office !== "president" && office !== "senate" && office !== "house") {
    return { ok: false, message: "office must be president, senate, or house" };
  }
  const size = parsed.value.limit?.trim() ?? "100";
  const limit = Number(size);
  if (!/^\d+$/.test(size) || limit < 1 || limit > 100) {
    return { ok: false, message: "limit must be an integer from 1 to 100" };
  }
  const cursor = parsed.value.cursor?.trim() ?? null;
  if (cursor != null && !isResourceId(cursor)) return { ok: false, message: "cursor is invalid" };
  return { ok: true, query: { cycles, state, office, limit, cursor } };
}

export function zipLookupBody(input: { zip: string; year: number; hit: ZipDistrictHit; races: readonly Race[]; }): ZipLookupResponse {
  const senateRaceId = HOUSE_SEATS[input.hit.state] != null ? buildRaceId({
    office: "senate",
    cycle: input.year,
    state: input.hit.state,
    district: null
  }) : null;
  const districts = [...input.hit.districts].sort().map(raw => {
    const id = normalizeRegionId("district", raw, input.hit.state);
    const district = id?.slice(3) ?? raw;
    const raceId = buildRaceId({ office: "house", cycle: input.year, state: input.hit.state, district });
    return { district, raceId };
  });
  const raceIds = [...(senateRaceId ? [senateRaceId] : []), ...districts.map(row => row.raceId)];
  const byId = new Map(input.races.map(race => [race.raceId, race]));
  return versioned({
    zip: input.zip,
    year: input.year,
    state: input.hit.state,
    districts,
    senateRaceId,
    raceIds,
    races: raceIds.flatMap(raceId => {
      const race = byId.get(raceId);
      if (!race || !raceMatchesCycle(race, input.year)) return [];
      return [signalRace(race)];
    })
  });
}
type ZipLookupQuery = { zip: string; year: number; };
type ZipQueryResult = { ok: true; query: ZipLookupQuery; } | { ok: false; message: string; };

export function parseZipLookupQuery(url: URL): ZipQueryResult {
  const parsed = queryFields(url, ["zip", "year", "cycle"], true);
  if (!parsed.ok) return parsed;
  if (!parsed.value.zip) return { ok: false, message: "zip is required" };
  const zip = normalizeZip(parsed.value.zip);
  if (!zip) return { ok: false, message: "zip must be a 5-digit ZIP code" };
  const year = queryYear(parsed.value, "year");
  if (!year.ok) return year;
  if (year.value == null) return { ok: false, message: "year is required" };
  return { ok: true, query: { zip, year: year.value } };
}

function sameOrigin(request: Request, json = true) {
  if (request.headers.get("origin") !== originFromRequest(request)) return Response.json({ error: "forbidden" }, { status: 403 });
  if (json && request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return Response.json({
    error: "unsupported_media_type"
  }, { status: 415 });
}

async function adminForm(request: Request) {
  const denied = sameOrigin(request);
  if (denied) return denied;
  const admin = await adminActor();
  if (!admin) return Response.json({ message: "Sign in with an admin account." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Could not read that form." }, { status: 400 });
  }
  return { admin, body };
}

export async function postAdminChecks(request: Request): Promise<Response> {
  const form = await adminForm(request);
  if (form instanceof Response) return form;
  const { admin, body } = form;
  const record = body && typeof body === "object" ? body as Record<string, unknown> : null;
  const targetType = parseCheckTarget(record?.targetType);
  const targetId = parseCheckId(record?.targetId);
  const note = parseCheckNote(record?.note);
  if (!targetType || !targetId || record?.note && note == null && record.note !== "") {
    return Response.json({ message: "Choose a race or candidate and a short note." }, { status: 400 });
  }
  try {
    await addCheck({ targetType, targetId, checkedAt: new Date().toISOString(), note, by: admin.email });
  } catch (error) {
    console.error("check write failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "The check was not saved." }, { status: 503 });
  }
  return Response.json({ ok: true });
}

export async function putAdminCopy(request: Request): Promise<Response> {
  const form = await adminForm(request);
  if (form instanceof Response) return form;
  const { admin, body } = form;
  if (!body || typeof body !== "object") return Response.json({ message: "Could not read that form." }, { status: 400 });
  const record = body as Record<string, unknown>;
  let current: SiteCopy;
  try {
    current = await getSiteCopy();
  } catch (error) {
    console.error("copy read failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "Site copy could not be loaded." }, { status: 503 });
  }
  for (const field of COPY_FIELDS) {
    const text = record[field];
    if (text === "" || text == null) {
      current[field] = null;
      continue;
    }
    const parsed = readCopyField(text);
    if (!parsed) return Response.json({ message: "Each field must be 2,000 characters or fewer." }, { status: 400 });
    current[field] = parsed;
  }
  current.updatedAt = new Date().toISOString();
  current.updatedBy = admin.email;
  try {
    await saveSiteCopy(current);
  } catch (error) {
    console.error("copy write failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "Not saved. This server cannot write site copy yet." }, { status: 503 });
  }
  return Response.json({ ok: true });
}

export async function postAdminCorrections(request: Request): Promise<Response> {
  const form = await adminForm(request);
  if (form instanceof Response) return form;
  const { admin, body } = form;
  const record = body && typeof body === "object" ? body as Record<string, unknown> : null;
  const correctionId = typeof record?.correctionId === "string" ? record.correctionId.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(correctionId)) {
    return Response.json({ message: "That report was not found." }, { status: 400 });
  }
  if (record?.status !== "new" && record?.status !== "reviewing" && record?.status !== "fixed" && record?.status !== "rejected") {
    return Response.json({ message: "Choose new, reviewing, fixed, or rejected." }, { status: 400 });
  }
  const status = parseCorrectionStatus(record.status);
  try {
    const saved = await createDynamoRepository().updateCorrectionStatus(correctionId, status, admin.email, new Date().toISOString());
    if (!saved) return Response.json({ message: "That report was not found." }, { status: 404 });
  } catch (error) {
    console.error("correction status failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "Status was not saved." }, { status: 503 });
  }
  return Response.json({ ok: true });
}

export async function postAdminMedia(request: Request): Promise<Response> {
  const denied = sameOrigin(request);
  if (denied) return denied;
  const admin = await adminActor();
  if (!admin) return Response.json({ message: "Sign in with an admin account." }, { status: 401 });
  const bucket = mediaBucketName();
  if (!bucket) return Response.json({ message: "Image storage is not set up." }, { status: 503 });
  const body = await readBody(request);
  const slot = parseMediaSlot(body?.slot);
  const contentType = body?.contentType === "image/jpeg" ? "image/jpeg" : null;
  const bytes = typeof body?.bytes === "number" ? body.bytes : 0;
  if (!slot || !contentType || bytes < 1 || bytes > MAX_MEDIA_BYTES) {
    return Response.json({ message: "Use a JPEG under 2 MB." }, { status: 400 });
  }
  const key = brandObjectKey(slot, contentType);
  if (!key) return Response.json({ message: "Use a JPEG under 2 MB." }, { status: 400 });
  try {
    const uploadUrl = await presignBrandUpload({ bucket, key, contentType });
    return Response.json({ uploadUrl, key });
  } catch (error) {
    console.error("presign failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "Image storage is not set up." }, { status: 503 });
  }
}

export async function putAdminMedia(request: Request): Promise<Response> {
  const denied = sameOrigin(request);
  if (denied) return denied;
  const admin = await adminActor();
  if (!admin) return Response.json({ message: "Sign in with an admin account." }, { status: 401 });
  const body = await readBody(request);
  const slot = parseMediaSlot(body?.slot);
  const key = typeof body?.key === "string" ? body.key : "";
  if (!slot || !isBrandKey(slot, key)) return Response.json({ message: "That image key is not allowed." }, { status: 400 });
  try {
    const copy = await getSiteCopy();
    if (slot === "logo") copy.logoKey = key;
    if (slot === "hero") copy.heroKey = key;
    if (slot === "founder") copy.founderKey = key;
    copy.updatedAt = new Date().toISOString();
    copy.updatedBy = admin.email;
    await saveSiteCopy(copy);
  } catch (error) {
    console.error("media attach failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "The image was not attached." }, { status: 503 });
  }
  return Response.json({ ok: true });
}

export async function postAlertsDispatch(request: Request): Promise<Response> {
  if (!canDispatch(request)) return unauthorized();
  const topic = alertsTopic();
  if (!topic) return json({ error: "unavailable" }, 503);
  try {
    const { published, failed, sources } = await dispatchAlerts(topic);
    return json({ published, sources }, failed ? 503 : 200);
  } catch (error) {
    console.error("alert dispatch failed", error instanceof Error ? error.name : "Error");
    return json({ error: "unavailable" }, 503);
  }
}

export async function putAlertsEmail(request: Request): Promise<Response> {
  const denied = sameOrigin(request);
  if (denied) return denied;
  const user = await currentUser();
  if (!user) return unauthorized();
  const body = await readObject(request);
  if (typeof body?.enabled !== "boolean") return json({ error: "bad_request" }, 400);
  if (body.enabled && !user.emailVerified) return json({ error: "verify_email" }, 403);
  const topic = alertsTopic();
  if (!topic) return json({ error: "unavailable" }, 503);
  try {
    await setEmailAlerts(user, body.enabled, topic);
    return json({ enabled: body.enabled });
  } catch (error) {
    console.error("email alert update failed", error instanceof Error ? error.name : "Error");
    return json({ error: "unavailable" }, 503);
  }
}

export async function postAuthSignIn(request: Request): Promise<Response> {
  const denied = sameOrigin(request);
  if (denied) return denied;
  const settings = cognitoSettings();
  if (!settings) return notConfigured();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, reason: "bad_request" }, { status: 400 });
  }
  const record = body && typeof body === "object" ? body as Record<string, unknown> : null;
  const email = normalizeEmail(record?.email);
  const password = typeof record?.password === "string" ? record.password : "";
  if (!email || !password) {
    return Response.json({ ok: false, reason: "bad_request", message: "Enter email and password." }, { status: 400 });
  }
  try {
    const tokens = await signIn(settings, email, password);
    await setSessionCookies(tokens.idToken, tokens.refreshToken);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("sign-in failed:", error instanceof Error ? error.name : "Error");
    const failure = cognitoFailure(error);
    return Response.json({ ok: false, message: failure.message }, { status: failure.status });
  }
}

export async function postAuthSignUp(request: Request): Promise<Response> {
  const denied = sameOrigin(request);
  if (denied) return denied;
  const settings = cognitoSettings();
  if (!settings) return notConfigured();
  const body = await readBody(request);
  if (!body) return Response.json({ ok: false, reason: "bad_request" }, { status: 400 });
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!email) return Response.json({ ok: false, reason: "bad_request", message: "Enter a valid email." }, { status: 400 });
  try {
    if (code) {
      if (!/^[0-9A-Za-z]{4,12}$/.test(code)) {
        return Response.json({ ok: false, reason: "bad_request", message: "Enter the code from your email." }, { status: 400 });
      }
      await confirmSignUp(settings, email, code);
      return Response.json({ ok: true, next: "sign-in" });
    }
    const problem = passwordError(password);
    if (problem) return Response.json({ ok: false, reason: "bad_request", message: problem }, { status: 400 });
    await signUp(settings, email, password);
    return Response.json({ ok: true, next: "confirm" });
  } catch (error) {
    console.error("sign-up failed:", error instanceof Error ? error.name : "Error");
    const failure = cognitoFailure(error);
    return Response.json({ ok: false, message: failure.message }, { status: failure.status });
  }
}

export async function getFollows(): Promise<Response> {
  const user = await currentUser();
  if (!user) return Response.json({ reason: "sign_in" }, { status: 401 });
  try {
    const follows = await listFollows(user.sub);
    return Response.json({ follows });
  } catch (error) {
    console.error("list follows failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ reason: "unavailable" }, { status: 503 });
  }
}

export async function postFollows(request: Request): Promise<Response> {
  return writeFollow(request, "save");
}

export async function deleteFollows(request: Request): Promise<Response> {
  return writeFollow(request, "delete");
}

async function writeFollow(request: Request, mode: "save" | "delete"): Promise<Response> {
  const denied = sameOrigin(request);
  if (denied) return denied;
  const user = await currentUser();
  if (!user) return Response.json({ reason: "sign_in" }, { status: 401 });
  const body = await readBody(request);
  try {
    const result = await changeFollow(user.sub, body, mode === "delete");
    if (result === "follow_limit") return Response.json({ reason: result, message: FOLLOW_LIMIT_MESSAGE }, { status: 409 });
    if (result === "bad_request") {
      return Response.json({ reason: "bad_request" }, { status: 400 });
    }
  } catch (error) {
    console.error("follow write failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ reason: "unavailable", message: "Could not save this follow." }, { status: 503 });
  }
  return Response.json({ ok: true });
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

function notFound(): Response {
  return json({ error: "not_found" }, 404);
}

function unavailable(): Response {
  return json({ error: "unavailable" }, 503);
}

function pageRaces(races: readonly Race[], query: RaceListQuery): { races: Race[]; nextCursor: string | null; } {
  const sorted = filterRaces(races, query).sort((a, b) => a.raceId.localeCompare(b.raceId));
  const cursor = query.cursor;
  const start = cursor ? sorted.findIndex(race => race.raceId > cursor) : 0;
  if (cursor && start === -1) {
    return { races: [], nextCursor: null };
  }
  const slice = sorted.slice(start, start + query.limit);
  const last = slice[slice.length - 1];
  const more = start + slice.length < sorted.length;
  return { races: slice, nextCursor: more && last ? last.raceId : null };
}

function resource(operation: string, load: (repo: ApiRepository, id: string) => Promise<unknown>) {
  return (request: Request, id: string, deps: ApiDeps) => defineRoute({
    operation,
    auth: "apiKey",
    parse: () => ({ ok: true, query: id }),
    run: async () => isResourceId(id) ? load(deps.repository(), id) : notFound()
  })(request, deps);
}
export const getRaces = defineRoute({
  auth: "apiKey",
  operation: "listRacesByCycle",
  parse: (url, deps) => parseRaceListQuery(url, deps.env, deps.now ?? new Date()),
  async run({ deps, query }) {
    const repo = deps.repository();
    const listed = (await Promise.all(query.cycles.map(cycle => loadCycleRaces(repo, cycle)))).flat();
    const page = pageRaces(listed, query);
    const coverage = await raceCoverage(repo, listed, query.cycles, query.state);
    return versioned<Omit<RaceListResponse, "version">>({ cycles: query.cycles, ...page, ...coverage });
  }
});
export const getRace = resource("getRace", async (repo, raceId) => {
  const race = await loadVisibleRace(repo, raceId);
  if (!race) return notFound();
  const candidates = await raceCandidates(repo, race);
  const signaled = signalRace(race);
  const { cycle } = race;
  const rows = cycle == null ? [] : await storedCycle(repo, cycle);
  const coverage = await raceCoverage(repo, rows, cycle == null ? [] : [cycle], race.state);
  return versioned<Omit<RaceResponse, "version">>({ race: signaled, candidates, ...coverage });
});
export const getCandidate = resource("getCandidate", async (repo, id) => (await loadCandidateWithRace(repo, id)) ?? notFound());
export const getCandidateFilings = resource("listFilingsForCandidate", async (repo, candidateId) => {
  const presented = await loadPublicCandidate(repo, candidateId);
  if (!presented) return notFound();
  const filings = await loadCandidateFilings(repo, candidateId);
  return versioned<Omit<FilingsResponse, "version">>({ candidate: presented, filings });
});
export const getZipLookup = defineRoute({
  auth: "apiKey",
  operation: "lookupZip",
  parse: parseZipLookupQuery,
  invalid: zipBadRequest,
  async run({ deps, query }) {
    const lookup = deps.lookupZip ?? censusZipDistricts;
    let hit;
    try {
      hit = await lookup(query.zip);
    } catch (error) {
      logZipLookup(error);
      return isZipTimeout(error) ? zipTimeout() : unavailable();
    }
    if (!hit) {
      return json({ error: "not_found", message: "No congressional district is published for that ZIP", code: "zip_not_found" }, 404);
    }
    const races = await loadStoredRaces(deps.repository(), [query.year]);
    return zipLookupBody({ ...query, hit, races });
  }
});
export const getFreshness = defineRoute({
  auth: "apiKey",
  operation: "getWatermark",
  parse: () => ({ ok: true, query: null }),
  async run({ deps }) {
    return freshnessBody(await deps.repository().getWatermark());
  }
});

async function loadCandidateWithRace(repo: ApiRepository, candidateId: string): Promise<CandidateResponse | null> {
  const presented = await loadPublicCandidate(repo, candidateId);
  if (!presented) return null;
  const race = await loadVisibleRace(repo, presented.raceId);
  const listed = race ? await loadPublicCandidates(repo, race.raceId) : [];
  const group = listed.find(row => row.candidateId === presented.candidateId || row.alternateFilings.some(alternate => alternate.candidateId === presented.candidateId)) ?? presented;
  const linked = race ? await withCrossContestFilings(repo, [group], race) : [group];
  const person = linked[0] ?? group;
  return versioned({
    candidate: { ...presented, filings: person.filings, writeIn: person.writeIn, multiFiling: person.multiFiling },
    race: race ? signalRace(race) : null
  });
}

function freshnessBody(watermark: IngestWatermark | null): FreshnessResponse {
  return versioned({ watermark, ...filingScope, refreshedAt: watermark?.updatedAt ?? null });
}

function zipBadRequest(message: string): Response {
  const invalidZip = /zip must be a 5-digit/i.test(message);
  return json({ error: "bad_request", message, ...(invalidZip ? { code: "invalid_zip" } : {}) }, 400);
}

function zipTimeout(): Response {
  return json({ error: "unavailable", message: "ZIP lookup did not finish in time.", code: "timeout" }, 503);
}

function isZipTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "AbortError" || error.name === "TimeoutError" || error instanceof ZipLookupError && /timed out/i.test(error.message);
}

function logZipLookup(error: unknown): void {
  const name = error instanceof ZipLookupError || error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`ZIP lookup failed: ${name}: ${message}`);
}

async function raceCoverage(repo: ApiRepository, rows: Race[], cycles: readonly number[], state: string | null) {
  const refreshedAt = (await repo.getWatermark())?.updatedAt ?? null;
  return { refreshedAt, coverage: { ...filingScope, refreshedAt, house: houseCoverageForRaces(rows, cycles, state) } };
}
const ALLOWED = new Set<string>(NEWS_CATEGORIES);

export async function getNewsFeed(): Promise<Response> {
  const user = await currentUser();
  if (!user) return Response.json({ reason: "sign_in" }, { status: 401 });
  try {
    const feed = await readNewsFeed(user.sub);
    return Response.json({ feed });
  } catch (error) {
    console.error("news feed read failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ reason: "unavailable" }, { status: 503 });
  }
}

export async function putNewsFeed(request: Request): Promise<Response> {
  const denied = sameOrigin(request);
  if (denied) return denied;
  const user = await currentUser();
  if (!user) return Response.json({ reason: "sign_in" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ reason: "bad_request" }, { status: 400 });
  }
  const record = body && typeof body === "object" ? body as Record<string, unknown> : null;
  const feed = parseFeed(record);
  if (!feed) return Response.json({ reason: "bad_request" }, { status: 400 });
  try {
    await saveNewsFeed(user.sub, feed);
  } catch (error) {
    console.error("news feed write failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "Feed choices were not saved." }, { status: 503 });
  }
  return Response.json({ ok: true });
}

function parseFeed(record: Record<string, unknown> | null): NewsFeed | null {
  if (!record) return null;
  const states = Array.isArray(record.states) ? record.states.filter((value): value is string => typeof value === "string" && /^[A-Za-z]{2}$/.test(value)).map(value => value.toUpperCase()) : [];
  const categories = Array.isArray(record.categories) ? record.categories.filter((value): value is string => typeof value === "string" && ALLOWED.has(value)) : [];
  return { states: [...new Set(states)].slice(0, 56), categories };
}
export const getV1MeFollows = accountRoute("listFollows", async sub => ({ follows: await listFollows(sub) }));

function write(remove: boolean) {
  return accountRoute("changeFollow", async (sub, body) => {
    const result = await changeFollow(sub, body, remove);
    if (result === "follow_limit") return json({ error: result, message: FOLLOW_LIMIT_MESSAGE }, 409);
    if (result === "bad_request") return json({ error: result }, 400);
    return { ok: true };
  }, true);
}
export const putV1MeFollows = write(false);
export const deleteV1MeFollows = write(true);
export const getV1MePreferences = accountRoute("getPreferences", async sub => ({ preferences: await getPreferences(sub) }));
export const putV1MePreferences = accountRoute("savePreferences", async (sub, body) => {
  if (!body) return json({ error: "bad_request" }, 400);
  const values: Partial<Preferences> = {};
  if ("geography" in body) {
    values.geography = kyPlace(body.geography);
    if (!values.geography && body.geography !== null) return json({ error: "bad_request" }, 400);
  }
  if ("issues" in body) {
    if (!Array.isArray(body.issues) || body.issues.length > 100) return json({ error: "bad_request" }, 400);
    values.issues = validIssues(body.issues);
  }
  if (!Object.keys(values).length) return json({ error: "bad_request" }, 400);
  return { preferences: await savePreferences(sub, values, body.seedIssues === true) };
}, true);

export function buildZipLookupRequest(input: { zip: string; year: number; origin: string; env?: Record<string, string | undefined>; }): { ok: true; request: Request; } | { ok: false; reason: "bad_request"; message: string; } {
  const zip = normalizeZip(input.zip);
  if (!zip) return { ok: false, reason: "bad_request", message: "Enter a 5-digit ZIP code." };
  if (!Number.isInteger(input.year) || input.year < 1980 || input.year > 2100) {
    return { ok: false, reason: "bad_request", message: "Enter a valid election year." };
  }
  const env = input.env ?? process.env;
  const url = new URL(withBasePath("/api/v1/lookup/zip", env), input.origin);
  url.searchParams.set("zip", zip);
  url.searchParams.set("year", String(input.year));
  const headers = new Headers({ accept: "application/json" });
  const key = env.CANDATE_API_KEY?.trim() ?? "";
  if (key) {
    headers.set("authorization", `Bearer ${key}`);
    headers.set("x-api-key", key);
  }
  return { ok: true, request: new Request(url, { method: "GET", headers }) };
}

export async function requestZipLookup(input: {
  zip: string;
  year: number;
  origin: string;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  signal?: AbortSignal;
  callHandler?: (request: Request) => Promise<Response>;
}): Promise<ZipLookupResult> {
  const built = buildZipLookupRequest(input);
  if (!built.ok) return { ok: false, reason: "bad_request", message: built.message };
  if (input.signal?.aborted) throw abortError();
  const env = input.env ?? process.env;
  const timeoutMs = input.timeoutMs ?? ZIP_LOOKUP_TIMEOUT_MS;
  const call = input.callHandler ?? ((request: Request) => getZipLookup(request, liveApiDeps(env)));
  try {
    const response = await withTimeout(call(built.request), timeoutMs, input.signal);
    return await readZipResponse(response);
  } catch (error) {
    if (isAbortError(error)) {
      if (input.signal?.aborted) throw error;
      return { ok: false, reason: "timeout", message: null };
    }
    return { ok: false, reason: "unavailable", message: null };
  }
}

async function readZipResponse(response: Response): Promise<ZipLookupResult> {
  if (response.status === 200) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { ok: false, reason: "bad_response", message: null };
    }
    const payload = parseZipLookup(body);
    if (!payload) return { ok: false, reason: "bad_response", message: null };
    return { ok: true, payload };
  }
  const detail = await readErrorDetail(response);
  if (response.status === 404 || detail.code === "zip_not_found") {
    return { ok: false, reason: "not_found", message: detail.message };
  }
  if (response.status === 400 || detail.code === "invalid_zip") {
    return { ok: false, reason: "bad_request", message: detail.message };
  }
  return { ok: false, reason: "unavailable", message: null };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  void promise.catch(() => {});
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    let settled = false;
    const clock: { id?: ReturnType<typeof setTimeout>; } = {};
    const finish = (settle: () => void) => {
      if (settled) return;
      settled = true;
      if (clock.id) clearTimeout(clock.id);
      signal?.removeEventListener("abort", onAbort);
      settle();
    };
    const onAbort = () => finish(() => reject(abortError()));
    clock.id = setTimeout(() => finish(() => reject(timeoutError())), timeoutMs);
    signal?.addEventListener("abort", onAbort);
    promise.then(value => finish(() => resolve(value)), (error: unknown) => finish(() => reject(error)));
  });
}

function timeoutError(): Error {
  const error = new Error("timeout");
  error.name = "TimeoutError";
  return error;
}

function abortError(): Error {
  const error = new Error("aborted");
  error.name = "AbortError";
  return error;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}
const MAX_NOTE = 2000;

export async function postCorrection(request: Request, deps: {
  perIp: RateLimiter;
  daily: RateLimiter;
  save: (correction: StoredCorrection) => Promise<void>;
  now?: () => number;
}): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ stored: false, reason: "bad_request" }, { status: 400 });
  }
  const record = body && typeof body === "object" ? body as Record<string, unknown> : {};
  if (typeof record.website === "string" && record.website.length > 0) return success();
  const note = readNote(record.note);
  if (!note) return Response.json({ stored: false, reason: "bad_request" }, { status: 400 });
  const now = deps.now?.() ?? Date.now();
  let decision;
  try {
    const ip = await deps.perIp.take(trustedClientAddress(request), now);
    decision = ip.ok ? await deps.daily.take("corrections-daily", now) : ip;
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  if (!decision.ok) {
    return Response.json({ stored: false, message: "Too many notes. Try again later." }, { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } });
  }
  const correction: StoredCorrection = {
    correctionId: randomUUID(),
    raceId: shortId(record.raceId),
    candidateId: shortId(record.candidateId),
    note,
    createdAt: new Date(now).toISOString(),
    status: "new",
    statusLog: []
  };
  try {
    await deps.save(correction);
  } catch (error) {
    console.error("correction write failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ stored: false, reason: "not_permitted", message: "Couldn't send. Try again." }, { status: 503 });
  }
  return success();
}

function success(): Response {
  return Response.json({ stored: true, message: "Saved for review. It is not published on the race page." });
}

function readNote(note: unknown): string | null {
  if (typeof note !== "string") return null;
  const text = note.trim();
  if (!text || text.length > MAX_NOTE) return null;
  return text;
}

function shortId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > 80) return null;
  return text;
}

export async function routeV1(method: string, segments: string[], request: Request): Promise<Response> {
  const path = segments.join("/");
  if (path === "me/follows") {
    if (method === "GET") return getV1MeFollows(request);
    if (method === "PUT") return putV1MeFollows(request);
    if (method === "DELETE") return deleteV1MeFollows(request);
  }
  if (path === "me/preferences") {
    if (method === "GET") return getV1MePreferences(request);
    if (method === "PUT") return putV1MePreferences(request);
  }
  if (method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const [resource, id, child] = segments;
  if (path === "races") return liveRoute(getRaces)(request);
  if (path === "lookup/zip") return liveRoute(getZipLookup)(request);
  if (path === "freshness") return liveRoute(getFreshness)(request);
  if (segments.length === 2 && resource === "races") return getRace(request, id, liveApiDeps());
  if (resource === "candidates") {
    if (segments.length === 2) return getCandidate(request, id, liveApiDeps());
    if (segments.length === 3 && child === "filings") return getCandidateFilings(request, id, liveApiDeps());
  }
  return notFound();
}

export async function getSession(): Promise<Response> {
  const user = await currentUser();
  const body = user ? { signedIn: true, email: user.email, admin: isAdmin(user) } : { signedIn: false, email: null, admin: false };
  return Response.json(body, { headers: { "cache-control": "private, no-store" }, });
}

export async function signOut(): Promise<Response> { await endSession(); return Response.json({ ok: true }); }

const correctionLimits = createCorrectionLimits();

export function saveCorrectionRequest(request: Request): Promise<Response> { return postCorrection(request, { ...correctionLimits, save: (correction) => createDynamoRepository().saveCorrection(correction), }); }
export const serveRaces = liveRoute(getRaces);
export const serveFreshness = liveRoute(getFreshness);
export const serveCandidate = liveResource("candidateId", getCandidate);
export const serveCandidateFilings = liveResource("candidateId", getCandidateFilings);
export const serveZipLookup = liveRoute(getZipLookup);
export const serveRace = liveResource("raceId", getRace);

type MediaParams = { params: Promise<{ slot: string }> };

export async function getMedia(_request: Request, { params }: MediaParams): Promise<Response> {
  const slot = parseMediaSlot((await params).slot);
  if (!slot) return new Response(null, { status: 404 });
  const bucket = mediaBucketName();
  if (!bucket) return new Response(null, { status: 404 });
  const copy = await loadSiteCopy();
  const key = slot === "logo" ? copy.logoKey : slot === "hero" ? copy.heroKey : copy.founderKey;
  if (!key) return new Response(null, { status: 404 });
  try {
    const object = await readBrandObject(bucket, key);
    if (!object) return new Response(null, { status: 404 });
    return new Response(Buffer.from(object.body), { headers: { "content-type": object.contentType, "cache-control": "private, max-age=60", }, });
  } catch (error) { console.error("media read failed:", error instanceof Error ? error.name : "Error"); return new Response(null, { status: 404 }); }
}
