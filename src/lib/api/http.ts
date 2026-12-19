import { logReadError, createDynamoRepository, type VoterRepository, readRacePartition, readWatermark } from "../data/repository";
import { type ZipDistrictHit } from "../geo/zip-districts";
import { createHash, timingSafeEqual } from "node:crypto";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import { cognitoSettings, currentUser } from "../auth/index";
import { versioned, isResourceId, type ZipLookupResponse } from "./contract";
import { readFileSync } from "node:fs";
import { parseCycle, cyclesFromEnv, isPostalState, HOUSE_SEATS, signalRace, raceMatchesCycle } from "../data/model";
import { type FederalOffice, type Race } from "../types";
import { buildRaceId } from "../finance/fec";
import { normalizeZip } from "../lookup/zip-view";
export type ApiRepository = Pick< VoterRepository, | "listRacesByCycle" | "getRace" | "listCandidatesForRace" | "getCandidate" | "listFilingsForCandidate" | "getWatermark" >;
export type ApiDeps = { env: Record<string, string | undefined>; now?: Date; repository: () => ApiRepository; lookupZip?: (zip: string) => Promise<ZipDistrictHit | null>; };

export function liveApiDeps(env: Record<string, string | undefined> = process.env): ApiDeps { return { env, repository: () => { const repo = createDynamoRepository();
      return { listRacesByCycle: readRacePartition, getRace: repo.getRace.bind(repo), listCandidatesForRace: repo.listCandidatesForRace.bind(repo),
        getCandidate: repo.getCandidate.bind(repo), listFilingsForCandidate: repo.listFilingsForCandidate.bind(repo), getWatermark: readWatermark }; } }; }
const BEARER = /^Bearer\s+(\S+)$/i;

export function timingSafeStringEqual(left: string, right: string): boolean { const a = createHash("sha256").update(left, "utf8").digest(); const b = createHash("sha256").update(right, "utf8").digest();
  return timingSafeEqual(a, b); }
let warnedMissingKey = false;
function warnMissingKey(): void { if (warnedMissingKey) return; warnedMissingKey = true; console.error("CANDATE_API_KEY is not set; refusing /api/v1 requests."); }

function authorizeApiRequest(request: Request, env: Record<string, string | undefined>): boolean { const expected = env.CANDATE_API_KEY?.trim() ?? ""; if (!expected) { warnMissingKey(); return false; }
  const authorization = request.headers.get("authorization"); const apiKeyHeader = request.headers.get("x-api-key"); if (authorization == null && apiKeyHeader == null) return false; const presented: string[] = [];
  if (authorization != null) { const match = BEARER.exec(authorization.trim()); const token = match?.[1]; if (!token) return false; presented.push(token); }
  if (apiKeyHeader != null) { const value = apiKeyHeader.trim(); if (!value) return false; presented.push(value); } let ok = presented.length > 0;
  for (const value of presented) { const match = timingSafeStringEqual(value, expected); ok = ok && match; } return ok; }
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } as const;
export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response { return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...headers } }); }
export function unauthorized(): Response { return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...JSON_HEADERS, "WWW-Authenticate": 'Bearer realm="candate"' } }); }
function rejectUnauthorized(request: Request, env: Record<string, string | undefined>): Response | null { if (authorizeApiRequest(request, env)) return null; return unauthorized(); }

export async function readObject(request: Request): Promise<Record<string, unknown> | null> { if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return null;
  const data: unknown = await request.json().catch(() => null); return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : null; }
type Identity = { sub: string }; type Access = { auth: "public" | "apiKey" } | { auth: "user" | "admin"; authorize: (request: Request) => Promise<Identity | null>; };
type Context<Q> = { deps: ApiDeps; query: Q; user: Identity | null; body: Record<string, unknown> | null; };

type Route<Q> = Access & { operation: string; parse: (url: URL, deps: ApiDeps) => { ok: true; query: Q } | { ok: false; message: string }; invalid?: (message: string) => Response; body?: boolean;
  rateLimit?: (request: Request) => Response | null | Promise<Response | null>; cache?: string; run: (context: Context<Q>) => Promise<unknown>; };

export function defineRoute<Q>(route: Route<Q>) { return async (request: Request, deps: ApiDeps): Promise<Response> => { try { let user = null; if (route.auth === "apiKey") {
        const denied = rejectUnauthorized(request, deps.env); if (denied) return denied; } else if ("authorize" in route) { user = await route.authorize(request); if (!user) return unauthorized(); }
      const limited = await route.rateLimit?.(request); if (limited) return limited; const parsed = route.parse(new URL(request.url), deps); if (!parsed.ok) {
        return route.invalid?.(parsed.message) ?? json({ error: "bad_request", message: parsed.message }, 400); } const body = route.body ? await readObject(request) : null;
      const result = await route.run({ deps, query: parsed.query, user, body }); if (result instanceof Response) return result; return json(result, 200, route.cache ? { "Cache-Control": route.cache } : {});
    } catch (error) { if (route.auth === "apiKey" || route.auth === "user") logReadError(route.operation, error); return json({ error: "unavailable" }, 503); } }; }
export function liveRoute(handler: (request: Request, deps: ApiDeps) => Promise<Response>) { return (request: Request) => handler(request, liveApiDeps()); }

export function liveResource<K extends string>( key: K, handler: (request: Request, id: string, deps: ApiDeps) => Promise<Response>, ) {
  return async (request: Request, context: { params: Promise<Record<K, string>> }) => { const params = await context.params; return handler(request, params[key], liveApiDeps()); }; }
const HOST = /^[a-z0-9.-]+(?::\d{1,5})?$/i; export const PRODUCTION_ORIGIN = "https://voter.naijei.com";

export function originFromHost(input: { host: string | null; proto: string | null; }): string { const host = input.host?.split(",")[0]?.trim().toLowerCase() ?? ""; if (!HOST.test(host)) return PRODUCTION_ORIGIN;
  const forwarded = input.proto?.split(",")[0]?.trim().toLowerCase() ?? "";
  const proto = forwarded === "http" || forwarded === "https" ? forwarded : host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https"; return `${proto}://${host}`; }

export function originFromRequest(request: Request): string { const url = new URL(request.url); return originFromHost({ host: request.headers.get("x-forwarded-host") ?? url.host, proto:
      request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "") }); }
const verifiers = new Map<string, ReturnType<typeof CognitoJwtVerifier.create>>();

async function bearerUser(token: string): Promise<{ sub: string } | null> { const settings = cognitoSettings(); if (!settings) return null; try { const key = `${settings.userPoolId}:${settings.clientId}`;
    let verifier = verifiers.get(key); if (!verifier) { verifier = CognitoJwtVerifier.create({ userPoolId: settings.userPoolId, clientId: settings.clientId, tokenUse: null }); verifiers.set(key, verifier); }
    const claims = await verifier.verify(token); return claims.sub && (claims.token_use === "access" || claims.token_use === "id") ? { sub: claims.sub } : null; } catch { return null; } }

export async function meUser(request: Request, readCookie = currentUser, verifyBearer = bearerUser) { const auth = request.headers.get("authorization");
  if (auth !== null) { const match = /^Bearer (\S+)$/i.exec(auth); return match ? verifyBearer(match[1]) : null; }
  if (request.method !== "GET" && request.headers.get("origin") !== originFromRequest(request)) return null; return readCookie(); }
type Action = (sub: string, body: Record<string, unknown> | null) => Promise<object>;

export function accountRoute(operation: string, action: Action, requiresBody = false, authorize = meUser) {
  return liveRoute(defineRoute({ auth: "user", authorize, operation, body: requiresBody, parse: () => ({ ok: true, query: null }), async run({ user, body }) { if (!user) return unauthorized();
      if (requiresBody && !body) return json({ error: "bad_request" }, 400); const result = await action(user.sub, body); return result instanceof Response ? result : versioned(result); } })); }
export function llmsText(input: { origin: string; basePath: string }): string {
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
export function openApiDocument(serverUrl: string): string { return readFileSync(process.cwd() + "/src/data/openapi.yaml", "utf8").replace("__SERVER_URL__", () => serverUrl); }
type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

function queryFields<K extends string>(url: URL, keys: K[], trim = false): Parsed<Record<K, string | null>> { const fields = {} as Record<K, string | null>; for (const key of keys) {
    const values = url.searchParams.getAll(key); if (values.length > 1) return { ok: false, message: `${key} must be a single value` }; fields[key] = trim ? values[0]?.trim() || null : values[0] ?? null; }
  return { ok: true, value: fields }; }

function queryYear(fields: Record<"year" | "cycle", string | null>, first: "year" | "cycle"): Parsed<number | null> { let selected: number | null = null;
  for (const key of [first, first === "year" ? "cycle" : "year"] as const) { const value = fields[key]; if (value == null) continue; const year = parseCycle(value);
    if (year == null) return { ok: false, message: `${key} must be an integer from 1980 to 2100` }; if (selected != null && selected !== year) return { ok: false, message: "year and cycle must match" };
    selected = year; } return { ok: true, value: selected }; }
export type RaceListQuery = { cycles: number[]; state: string | null; office: FederalOffice | null; limit: number; cursor: string | null; };
type RaceQueryResult = { ok: true; query: RaceListQuery } | { ok: false; message: string };

export function parseRaceListQuery(url: URL, env: Record<string, string | undefined>, now: Date = new Date()): RaceQueryResult {
  const parsed = queryFields(url, ["cycle", "year", "state", "office", "limit", "cursor"]); if (!parsed.ok) return parsed; const year = queryYear(parsed.value, "cycle"); if (!year.ok) return year;
  const cycles = year.value == null ? cyclesFromEnv(env, now) : [year.value]; const state = parsed.value.state?.trim().toUpperCase() ?? null;
  if (state != null && !isPostalState(state)) { return { ok: false, message: "state must be a two-letter postal code" }; } const office = parsed.value.office?.trim().toLowerCase() ?? null;
  if (office != null && office !== "president" && office !== "senate" && office !== "house") { return { ok: false, message: "office must be president, senate, or house" }; }
  const size = parsed.value.limit?.trim() ?? "100"; const limit = Number(size); if (!/^\d+$/.test(size) || limit < 1 || limit > 100) { return { ok: false, message: "limit must be an integer from 1 to 100" }; }
  const cursor = parsed.value.cursor?.trim() ?? null; if (cursor != null && !isResourceId(cursor)) return { ok: false, message: "cursor is invalid" };
  return { ok: true, query: { cycles, state, office, limit, cursor } }; }

export function zipLookupBody(input: { zip: string; year: number; hit: ZipDistrictHit; races: readonly Race[]; }): ZipLookupResponse {
  const senateRaceId = HOUSE_SEATS[input.hit.state] != null ? buildRaceId({ office: "senate", cycle: input.year, state: input.hit.state, district: null }) : null;
  const districts = [...input.hit.districts].sort().map((district) => ({ district, raceId: buildRaceId({ office: "house", cycle: input.year, state: input.hit.state, district }) }));
  const raceIds = [ ...(senateRaceId ? [senateRaceId] : []), ...districts.map((row) => row.raceId), ]; const byId = new Map(input.races.map((race) => [race.raceId, race]));
  return versioned({ zip: input.zip, year: input.year, state: input.hit.state, districts, senateRaceId, raceIds, races: raceIds.flatMap((raceId) => { const race = byId.get(raceId);
      if (!race || !raceMatchesCycle(race, input.year)) return []; return [signalRace(race)]; }) }); }
type ZipLookupQuery = { zip: string; year: number; }; type ZipQueryResult = { ok: true; query: ZipLookupQuery } | { ok: false; message: string };

export function parseZipLookupQuery(url: URL): ZipQueryResult { const parsed = queryFields(url, ["zip", "year", "cycle"], true); if (!parsed.ok) return parsed;
  if (!parsed.value.zip) return { ok: false, message: "zip is required" }; const zip = normalizeZip(parsed.value.zip); if (!zip) return { ok: false, message: "zip must be a 5-digit ZIP code" };
  const year = queryYear(parsed.value, "year"); if (!year.ok) return year; if (year.value == null) return { ok: false, message: "year is required" }; return { ok: true, query: { zip, year: year.value } }; }
