import { adminActor, currentUser, cognitoSettings, normalizeEmail, signIn, cognitoFailure, notConfigured, setSessionCookies, confirmSignUp, passwordError, signUp } from "@/lib/auth/index";
import { parseCheckId, parseCheckNote, parseCheckTarget, addCheck, getSiteCopy, saveSiteCopy, brandObjectKey, mediaBucketName, presignBrandUpload } from "@/lib/content/index";
import { isBrandKey, MAX_MEDIA_BYTES, parseMediaSlot, COPY_FIELDS, readCopyField, type SiteCopy } from "@/lib/content/copy";
import { createDynamoRepository, parseCorrectionStatus, storedCycle, loadCandidateFilings, loadPublicCandidate, loadStoredRaces, filterRaces, loadCycleRaces } from "@/lib/data/repository";
import { canDispatch, dispatchAlerts, alertsTopic, setEmailAlerts } from "@/lib/alerts/index";
import { liveApiDeps, json, unauthorized, readObject, originFromRequest, type ApiDeps, type ApiRepository, defineRoute, parseRaceListQuery, type RaceListQuery, zipLookupBody, parseZipLookupQuery, accountRoute } from "@/lib/api/http";
import { changeFollow, listFollows, getNewsFeed as readNewsFeed, saveNewsFeed, type NewsFeed, kyPlace, validIssues, getPreferences, savePreferences } from "@/lib/users/index";
import { FOLLOW_LIMIT_MESSAGE } from "@/lib/users/follow-keys";
import { signalRace, filingScope, houseCoverageForRaces, raceCandidates, withCrossContestFilings, loadPublicCandidates, loadVisibleRace } from "../data/model";
import { type IngestWatermark, type Race } from "../types";
import { isResourceId, versioned, type CandidateResponse, type FilingsResponse, type FreshnessResponse, type RaceListResponse, type RaceResponse, type Preferences } from "./contract";
import { censusZipDistricts, ZipLookupError } from "../geo/zip-districts";
import { NEWS_CATEGORIES } from "@/content/pilot";
import { readErrorDetail } from "@/lib/core/index";
import { withBasePath } from "@/lib/base-path";
import { normalizeZip, parseZipLookup, ZIP_LOOKUP_TIMEOUT_MS, type ZipLookupResult } from "@/lib/lookup/zip-view";
import { randomUUID } from "node:crypto";
import { trustedClientAddress, type RateLimiter } from "../limits/dynamo-limit";
import { type StoredCorrection } from "../data/repository";

function sameOrigin(request: Request, json = true) {
  if (request.headers.get("origin") !== originFromRequest(request)) return Response.json({ error: "forbidden" }, { status: 403 });
  if (json && request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return Response.json({ error: "unsupported_media_type" }, { status: 415 });
}
async function adminForm(request: Request) { const denied = sameOrigin(request); if (denied) return denied;
  const admin = await adminActor(); if (!admin) return Response.json({ message: "Sign in with an admin account." }, { status: 401 }); let body: unknown; try {
    body = await request.json(); } catch { return Response.json({ message: "Could not read that form." }, { status: 400 }); } return { admin, body }; }

export async function postAdminChecks(request: Request): Promise<Response> { const form = await adminForm(request); if (form instanceof Response) return form; const { admin, body } = form;
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null; const targetType = parseCheckTarget(record?.targetType); const targetId = parseCheckId(record?.targetId);
  const note = parseCheckNote(record?.note); if (!targetType || !targetId || (record?.note && note == null && record.note !== "")) {
    return Response.json({ message: "Choose a race or candidate and a short note." }, { status: 400 }); } try { await addCheck({ targetType, targetId, checkedAt: new Date().toISOString(), note, by: admin.email, });
  } catch (error) { console.error("check write failed:", error instanceof Error ? error.name : "Error"); return Response.json({ message: "The check was not saved." }, { status: 503 }); }
  return Response.json({ ok: true }); }

export async function putAdminCopy(request: Request): Promise<Response> { const form = await adminForm(request); if (form instanceof Response) return form; const { admin, body } = form;
  if (!body || typeof body !== "object") return Response.json({ message: "Could not read that form." }, { status: 400 }); const record = body as Record<string, unknown>; let current: SiteCopy; try {
    current = await getSiteCopy(); } catch (error) { console.error("copy read failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "Site copy could not be loaded." }, { status: 503 }); } for (const field of COPY_FIELDS) { const text = record[field]; if (text === "" || text == null) { current[field] = null;
      continue; } const parsed = readCopyField(text); if (!parsed) return Response.json({ message: "Each field must be 2,000 characters or fewer." }, { status: 400 }); current[field] = parsed; }
  current.updatedAt = new Date().toISOString(); current.updatedBy = admin.email; try { await saveSiteCopy(current); } catch (error) {
    console.error("copy write failed:", error instanceof Error ? error.name : "Error"); return Response.json({ message: "Not saved. This server cannot write site copy yet." }, { status: 503 }); }
  return Response.json({ ok: true }); }

export async function postAdminCorrections(request: Request): Promise<Response> { const form = await adminForm(request); if (form instanceof Response) return form; const { admin, body } = form;
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null; const correctionId = typeof record?.correctionId === "string" ? record.correctionId.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(correctionId)) { return Response.json({ message: "That report was not found." }, { status: 400 }); } if ( record?.status !== "new" && record?.status !== "reviewing" &&
    record?.status !== "fixed" && record?.status !== "rejected" ) { return Response.json({ message: "Choose new, reviewing, fixed, or rejected." }, { status: 400 }); }
  const status = parseCorrectionStatus(record.status); try { const saved = await createDynamoRepository().updateCorrectionStatus( correctionId, status, admin.email, new Date().toISOString(), );
    if (!saved) return Response.json({ message: "That report was not found." }, { status: 404 }); } catch (error) { console.error("correction status failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ message: "Status was not saved." }, { status: 503 }); } return Response.json({ ok: true }); }

export async function postAdminMedia(request: Request): Promise<Response> { const denied = sameOrigin(request); if (denied) return denied;
  const admin = await adminActor(); if (!admin) return Response.json({ message: "Sign in with an admin account." }, { status: 401 });
  const bucket = mediaBucketName(); if (!bucket) return Response.json({ message: "Image storage is not set up." }, { status: 503 }); const body = await readBody(request); const slot = parseMediaSlot(body?.slot);
  const contentType = body?.contentType === "image/jpeg" ? "image/jpeg" : null; const bytes = typeof body?.bytes === "number" ? body.bytes : 0; if (!slot || !contentType || bytes < 1 || bytes > MAX_MEDIA_BYTES) {
    return Response.json({ message: "Use a JPEG under 2 MB." }, { status: 400 }); } const key = brandObjectKey(slot, contentType);
  if (!key) return Response.json({ message: "Use a JPEG under 2 MB." }, { status: 400 }); try { const uploadUrl = await presignBrandUpload({ bucket, key, contentType }); return Response.json({ uploadUrl, key });
  } catch (error) { console.error("presign failed:", error instanceof Error ? error.name : "Error"); return Response.json({ message: "Image storage is not set up." }, { status: 503 }); } }

export async function putAdminMedia(request: Request): Promise<Response> { const denied = sameOrigin(request); if (denied) return denied;
  const admin = await adminActor(); if (!admin) return Response.json({ message: "Sign in with an admin account." }, { status: 401 });
  const body = await readBody(request); const slot = parseMediaSlot(body?.slot); const key = typeof body?.key === "string" ? body.key : "";
  if (!slot || !isBrandKey(slot, key)) return Response.json({ message: "That image key is not allowed." }, { status: 400 }); try { const copy = await getSiteCopy(); if (slot === "logo") copy.logoKey = key;
    if (slot === "hero") copy.heroKey = key; if (slot === "founder") copy.founderKey = key; copy.updatedAt = new Date().toISOString(); copy.updatedBy = admin.email; await saveSiteCopy(copy); } catch (error) {
    console.error("media attach failed:", error instanceof Error ? error.name : "Error"); return Response.json({ message: "The image was not attached." }, { status: 503 }); } return Response.json({ ok: true }); }

export async function postAlertsDispatch(request: Request): Promise<Response> { if (!canDispatch(request)) return unauthorized(); const topic = alertsTopic(); if (!topic) return json({ error: "unavailable" }, 503);
  try { const { published, failed, sources } = await dispatchAlerts(topic); return json({ published, sources }, failed ? 503 : 200); } catch (error) {
    console.error("alert dispatch failed", error instanceof Error ? error.name : "Error"); return json({ error: "unavailable" }, 503); } }

export async function putAlertsEmail(request: Request): Promise<Response> { const denied = sameOrigin(request); if (denied) return denied;
  const user = await currentUser();
  if (!user) return unauthorized(); const body = await readObject(request); if (typeof body?.enabled !== "boolean") return json({ error: "bad_request" }, 400);
  if (body.enabled && !user.emailVerified) return json({ error: "verify_email" }, 403); const topic = alertsTopic(); if (!topic) return json({ error: "unavailable" }, 503); try {
    await setEmailAlerts(user, body.enabled, topic); return json({ enabled: body.enabled }); } catch (error) { console.error("email alert update failed", error instanceof Error ? error.name : "Error");
    return json({ error: "unavailable" }, 503); } }

export async function postAuthSignIn(request: Request): Promise<Response> { const denied = sameOrigin(request); if (denied) return denied;
  const settings = cognitoSettings(); if (!settings) return notConfigured(); let body: unknown; try { body = await request.json(); } catch {
    return Response.json({ ok: false, reason: "bad_request" }, { status: 400 }); } const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const email = normalizeEmail(record?.email); const password = typeof record?.password === "string" ? record.password : ""; if (!email || !password) {
    return Response.json({ ok: false, reason: "bad_request", message: "Enter email and password." }, { status: 400 }); } try { const tokens = await signIn(settings, email, password);
    await setSessionCookies(tokens.idToken, tokens.refreshToken); return Response.json({ ok: true }); } catch (error) { console.error("sign-in failed:", error instanceof Error ? error.name : "Error");
    const failure = cognitoFailure(error); return Response.json({ ok: false, message: failure.message }, { status: failure.status }); } }

export async function postAuthSignUp(request: Request): Promise<Response> { const denied = sameOrigin(request); if (denied) return denied;
  const settings = cognitoSettings(); if (!settings) return notConfigured(); const body = await readBody(request);
  if (!body) return Response.json({ ok: false, reason: "bad_request" }, { status: 400 }); const email = normalizeEmail(body.email); const password = typeof body.password === "string" ? body.password : "";
  const code = typeof body.code === "string" ? body.code.trim() : ""; if (!email) return Response.json({ ok: false, reason: "bad_request", message: "Enter a valid email." }, { status: 400 }); try { if (code) {
      if (!/^[0-9A-Za-z]{4,12}$/.test(code)) { return Response.json({ ok: false, reason: "bad_request", message: "Enter the code from your email." }, { status: 400 }); } await confirmSignUp(settings, email, code);
      return Response.json({ ok: true, next: "sign-in" }); } const problem = passwordError(password); if (problem) return Response.json({ ok: false, reason: "bad_request", message: problem }, { status: 400 });
    await signUp(settings, email, password); return Response.json({ ok: true, next: "confirm" }); } catch (error) { console.error("sign-up failed:", error instanceof Error ? error.name : "Error");
    const failure = cognitoFailure(error); return Response.json({ ok: false, message: failure.message }, { status: failure.status }); } }

export async function getFollows(): Promise<Response> { const user = await currentUser(); if (!user) return Response.json({ reason: "sign_in" }, { status: 401 }); try { const follows = await listFollows(user.sub);
    return Response.json({ follows }); } catch (error) { console.error("list follows failed:", error instanceof Error ? error.name : "Error"); return Response.json({ reason: "unavailable" }, { status: 503 }); } }
export async function postFollows(request: Request): Promise<Response> { return writeFollow(request, "save"); }
export async function deleteFollows(request: Request): Promise<Response> { return writeFollow(request, "delete"); }

async function writeFollow(request: Request, mode: "save" | "delete"): Promise<Response> { const denied = sameOrigin(request); if (denied) return denied;
  const user = await currentUser(); if (!user) return Response.json({ reason: "sign_in" }, { status: 401 });
  const body = await readBody(request); try { const result = await changeFollow(user.sub, body, mode === "delete");
    if (result === "follow_limit") return Response.json({ reason: result, message: FOLLOW_LIMIT_MESSAGE }, { status: 409 }); if (result === "bad_request") {
      return Response.json({ reason: "bad_request" }, { status: 400 }); } } catch (error) { console.error("follow write failed:", error instanceof Error ? error.name : "Error");
    return Response.json({ reason: "unavailable", message: "Could not save this follow." }, { status: 503 }); } return Response.json({ ok: true }); }

async function readBody(request: Request): Promise<Record<string, unknown> | null> { try { const body = await request.json(); if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>; } catch { return null; } }
function notFound(): Response { return json({ error: "not_found" }, 404); }
function unavailable(): Response { return json({ error: "unavailable" }, 503); }

function pageRaces(races: readonly Race[], query: RaceListQuery): { races: Race[]; nextCursor: string | null } { const sorted = filterRaces(races, query).sort((a, b) => a.raceId.localeCompare(b.raceId));
  const cursor = query.cursor; const start = cursor ? sorted.findIndex((race) => race.raceId > cursor) : 0; if (cursor && start === -1) { return { races: [], nextCursor: null }; }
  const slice = sorted.slice(start, start + query.limit); const last = slice[slice.length - 1]; const more = start + slice.length < sorted.length;
  return { races: slice, nextCursor: more && last ? last.raceId : null }; }

function resource(operation: string, load: (repo: ApiRepository, id: string) => Promise<unknown>) {
  return (request: Request, id: string, deps: ApiDeps) => defineRoute({ operation, auth: "apiKey", parse: () => ({ ok: true, query: id }),
    run: async () => isResourceId(id) ? load(deps.repository(), id) : notFound() })(request, deps); }

export const getRaces = defineRoute({ auth: "apiKey", operation: "listRacesByCycle", parse: (url, deps) => parseRaceListQuery(url, deps.env, deps.now ?? new Date()), async run({ deps, query }) {
    const repo = deps.repository(); const listed = (await Promise.all(query.cycles.map((cycle) => loadCycleRaces(repo, cycle)))).flat(); const page = pageRaces(listed, query);
    const coverage = await raceCoverage(repo, listed, query.cycles, query.state); return versioned<Omit<RaceListResponse, "version">>({ cycles: query.cycles, ...page, ...coverage }); } });

export const getRace = resource("getRace", async (repo, raceId) => { const race = await loadVisibleRace(repo, raceId); if (!race) return notFound(); const candidates = await raceCandidates(repo, race);
  const signaled = signalRace(race); const { cycle } = race; const rows = cycle == null ? [] : await storedCycle(repo, cycle);
  const coverage = await raceCoverage(repo, rows, cycle == null ? [] : [cycle], race.state); return versioned<Omit<RaceResponse, "version">>({ race: signaled, candidates, ...coverage }); });
export const getCandidate = resource("getCandidate", async (repo, id) => await loadCandidateWithRace(repo, id) ?? notFound());

export const getCandidateFilings = resource("listFilingsForCandidate", async (repo, candidateId) => { const presented = await loadPublicCandidate(repo, candidateId); if (!presented) return notFound();
  const filings = await loadCandidateFilings(repo, candidateId); return versioned<Omit<FilingsResponse, "version">>({ candidate: presented, filings }); });

export const getZipLookup = defineRoute({ auth: "apiKey", operation: "lookupZip", parse: parseZipLookupQuery, invalid: zipBadRequest, async run({ deps, query }) { const lookup = deps.lookupZip ?? censusZipDistricts;
    let hit; try { hit = await lookup(query.zip); } catch (error) { logZipLookup(error); return isZipTimeout(error) ? zipTimeout() : unavailable(); } if (!hit) {
      return json({ error: "not_found", message: "No congressional district is published for that ZIP", code: "zip_not_found" }, 404); } const races = await loadStoredRaces(deps.repository(), [query.year]);
    return zipLookupBody({ ...query, hit, races }); } });
export const getFreshness = defineRoute({ auth: "apiKey", operation: "getWatermark", parse: () => ({ ok: true, query: null }), async run({ deps }) { return freshnessBody(await deps.repository().getWatermark()); } });

async function loadCandidateWithRace(repo: ApiRepository, candidateId: string): Promise<CandidateResponse | null> { const presented = await loadPublicCandidate(repo, candidateId); if (!presented) return null;
  const race = await loadVisibleRace(repo, presented.raceId); const listed = race ? await loadPublicCandidates(repo, race.raceId) : []; const group = listed.find((row) => row.candidateId === presented.candidateId ||
        row.alternateFilings.some((alternate) => alternate.candidateId === presented.candidateId)) ?? presented; const linked = race ? await withCrossContestFilings(repo, [group], race) : [group];
  const person = linked[0] ?? group; return versioned({ candidate: { ...presented, filings: person.filings, writeIn: person.writeIn, multiFiling: person.multiFiling }, race: race ? signalRace(race) : null }); }
function freshnessBody(watermark: IngestWatermark | null): FreshnessResponse { return versioned({ watermark, ...filingScope, refreshedAt: watermark?.updatedAt ?? null }); }
function zipBadRequest(message: string): Response { const invalidZip = /zip must be a 5-digit/i.test(message); return json({ error: "bad_request", message, ...(invalidZip ? { code: "invalid_zip" } : {}) }, 400); }
function zipTimeout(): Response { return json({ error: "unavailable", message: "ZIP lookup did not finish in time.", code: "timeout" }, 503); }

function isZipTimeout(error: unknown): boolean { if (!(error instanceof Error)) return false;
  return (error.name === "AbortError" || error.name === "TimeoutError" || (error instanceof ZipLookupError && /timed out/i.test(error.message))); }

function logZipLookup(error: unknown): void { const name = error instanceof ZipLookupError || error instanceof Error ? error.name : "Error"; const message = error instanceof Error ? error.message : "unknown error";
  console.error(`ZIP lookup failed: ${name}: ${message}`); }

async function raceCoverage(repo: ApiRepository, rows: Race[], cycles: readonly number[], state: string | null) { const refreshedAt = (await repo.getWatermark())?.updatedAt ?? null;
  return { refreshedAt, coverage: { ...filingScope, refreshedAt, house: houseCoverageForRaces(rows, cycles, state) } }; }
const ALLOWED = new Set<string>(NEWS_CATEGORIES);

export async function getNewsFeed(): Promise<Response> { const user = await currentUser(); if (!user) return Response.json({ reason: "sign_in" }, { status: 401 }); try { const feed = await readNewsFeed(user.sub);
    return Response.json({ feed }); } catch (error) { console.error("news feed read failed:", error instanceof Error ? error.name : "Error"); return Response.json({ reason: "unavailable" }, { status: 503 }); } }

export async function putNewsFeed(request: Request): Promise<Response> { const denied = sameOrigin(request); if (denied) return denied;
  const user = await currentUser(); if (!user) return Response.json({ reason: "sign_in" }, { status: 401 }); let body: unknown; try {
    body = await request.json(); } catch { return Response.json({ reason: "bad_request" }, { status: 400 }); } const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const feed = parseFeed(record); if (!feed) return Response.json({ reason: "bad_request" }, { status: 400 }); try { await saveNewsFeed(user.sub, feed); } catch (error) {
    console.error("news feed write failed:", error instanceof Error ? error.name : "Error"); return Response.json({ message: "Feed choices were not saved." }, { status: 503 }); } return Response.json({ ok: true }); }

function parseFeed(record: Record<string, unknown> | null): NewsFeed | null { if (!record) return null; const states = Array.isArray(record.states)
    ? record.states.filter((value): value is string => typeof value === "string" && /^[A-Za-z]{2}$/.test(value)).map((value) => value.toUpperCase()) : []; const categories = Array.isArray(record.categories)
    ? record.categories.filter((value): value is string => typeof value === "string" && ALLOWED.has(value)) : []; return { states: [...new Set(states)].slice(0, 56), categories }; }
export const getV1MeFollows = accountRoute("listFollows", async sub => ({ follows: await listFollows(sub) }));

function write(remove: boolean) { return accountRoute("changeFollow", async (sub, body) => { const result = await changeFollow(sub, body, remove);
    if (result === "follow_limit") return json({ error: result, message: FOLLOW_LIMIT_MESSAGE }, 409); if (result === "bad_request") return json({ error: result }, 400); return { ok: true }; }, true); }
export const putV1MeFollows = write(false); export const deleteV1MeFollows = write(true); export const getV1MePreferences = accountRoute("getPreferences", async sub => ({ preferences: await getPreferences(sub) }));

export const putV1MePreferences = accountRoute("savePreferences", async (sub, body) => { if (!body) return json({ error: "bad_request" }, 400); const values: Partial<Preferences> = {}; if ("geography" in body) {
    values.geography = kyPlace(body.geography); if (!values.geography && body.geography !== null) return json({ error: "bad_request" }, 400); } if ("issues" in body) {
    if (!Array.isArray(body.issues) || body.issues.length > 100) return json({ error: "bad_request" }, 400); values.issues = validIssues(body.issues); }
  if (!Object.keys(values).length) return json({ error: "bad_request" }, 400); return { preferences: await savePreferences(sub, values, body.seedIssues === true) }; }, true);

export function buildZipLookupRequest(input: { zip: string; year: number; origin: string; env?: Record<string, string | undefined>; }): { ok: true; request: Request } | { ok: false; reason: "bad_request"; message: string } {
  const zip = normalizeZip(input.zip); if (!zip) return { ok: false, reason: "bad_request", message: "Enter a 5-digit ZIP code." };
  if (!Number.isInteger(input.year) || input.year < 1980 || input.year > 2100) { return { ok: false, reason: "bad_request", message: "Enter a valid election year." }; } const env = input.env ?? process.env;
  const url = new URL(withBasePath("/api/v1/lookup/zip", env), input.origin); url.searchParams.set("zip", zip); url.searchParams.set("year", String(input.year));
  const headers = new Headers({ accept: "application/json" }); const key = env.CANDATE_API_KEY?.trim() ?? ""; if (key) { headers.set("authorization", `Bearer ${key}`); headers.set("x-api-key", key); }
  return { ok: true, request: new Request(url, { method: "GET", headers }) }; }

export async function requestZipLookup(input: { zip: string; year: number; origin: string; env?: Record<string, string | undefined>; timeoutMs?: number; signal?: AbortSignal; callHandler?: (request: Request) => Promise<Response>;
}): Promise<ZipLookupResult> { const built = buildZipLookupRequest(input); if (!built.ok) return { ok: false, reason: "bad_request", message: built.message }; if (input.signal?.aborted) throw abortError();
  const env = input.env ?? process.env; const timeoutMs = input.timeoutMs ?? ZIP_LOOKUP_TIMEOUT_MS; const call = input.callHandler ?? ((request: Request) => getZipLookup(request, liveApiDeps(env)));
  try { const response = await withTimeout(call(built.request), timeoutMs, input.signal); return await readZipResponse(response); } catch (error) { if (isAbortError(error)) { if (input.signal?.aborted) throw error;
      return { ok: false, reason: "timeout", message: null }; } return { ok: false, reason: "unavailable", message: null }; } }

async function readZipResponse(response: Response): Promise<ZipLookupResult> { if (response.status === 200) { let body: unknown;
    try { body = await response.json(); } catch { return { ok: false, reason: "bad_response", message: null }; } const payload = parseZipLookup(body);
    if (!payload) return { ok: false, reason: "bad_response", message: null }; return { ok: true, payload }; } const detail = await readErrorDetail(response);
  if (response.status === 404 || detail.code === "zip_not_found") { return { ok: false, reason: "not_found", message: detail.message }; }
  if (response.status === 400 || detail.code === "invalid_zip") { return { ok: false, reason: "bad_request", message: detail.message }; } return { ok: false, reason: "unavailable", message: null }; }

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> { void promise.catch(() => {}); return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; } let settled = false; const clock: { id?: ReturnType<typeof setTimeout> } = {};
    const finish = (settle: () => void) => { if (settled) return; settled = true; if (clock.id) clearTimeout(clock.id); signal?.removeEventListener("abort", onAbort); settle(); };
    const onAbort = () => finish(() => reject(abortError())); clock.id = setTimeout(() => finish(() => reject(timeoutError())), timeoutMs); signal?.addEventListener("abort", onAbort);
    promise.then((value) => finish(() => resolve(value)), (error: unknown) => finish(() => reject(error))); }); }
function timeoutError(): Error { const error = new Error("timeout"); error.name = "TimeoutError"; return error; }
function abortError(): Error { const error = new Error("aborted"); error.name = "AbortError"; return error; }
function isAbortError(error: unknown): boolean { return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError"); }
const MAX_NOTE = 2000;

export async function postCorrection(request: Request, deps: { perIp: RateLimiter; daily: RateLimiter; save: (correction: StoredCorrection) => Promise<void>; now?: () => number; }): Promise<Response> {
  let body: unknown; try { body = await request.json(); } catch { return Response.json({ stored: false, reason: "bad_request" }, { status: 400 }); }
  const record = body && typeof body === "object" ? body as Record<string, unknown> : {}; if (typeof record.website === "string" && record.website.length > 0) return success(); const note = readNote(record.note);
  if (!note) return Response.json({ stored: false, reason: "bad_request" }, { status: 400 }); const now = deps.now?.() ?? Date.now(); let decision;
  try { const ip = await deps.perIp.take(trustedClientAddress(request), now);
    decision = ip.ok ? await deps.daily.take("corrections-daily", now) : ip;
  } catch { return Response.json({ error: "unavailable" }, { status: 503 }); }
  if (!decision.ok) { return Response.json({ stored: false, message: "Too many notes. Try again later." }, { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } }); }
  const correction: StoredCorrection = { correctionId: randomUUID(), raceId: shortId(record.raceId), candidateId: shortId(record.candidateId), note, createdAt: new Date(now).toISOString(), status: "new", statusLog: [] };
  try { await deps.save(correction); } catch (error) { console.error("correction write failed:", error instanceof Error ? error.name : "Error"); return Response.json({ stored: false, reason: "not_permitted", message: "Couldn't send. Try again." }, { status: 503 }); }
  return success(); }
function success(): Response { return Response.json({ stored: true, message: "Saved for review. It is not published on the race page." }); }
function readNote(note: unknown): string | null { if (typeof note !== "string") return null; const text = note.trim(); if (!text || text.length > MAX_NOTE) return null; return text; }
function shortId(value: unknown): string | null { if (typeof value !== "string") return null; const text = value.trim(); if (!text || text.length > 80) return null; return text; }
