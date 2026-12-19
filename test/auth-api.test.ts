import { DeleteCommand, DynamoDBDocumentClient, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb"; import headers from "next/headers";
import { NextRequest } from "next/server"; import assert, { deepEqual, equal, match } from "node:assert/strict"; import test, { describe } from "node:test";
import { GET as callback } from "../src/app/sign-in/google/route"; import { GET as start } from "../src/app/sign-in/google/start/route";
import { changeFollow, ID_COOKIE, ID_MAX_AGE, REFRESH_COOKIE, REFRESH_MAX_AGE, sessionCookie, shouldRefresh } from "../src/lib/auth";
import { deviceKey, FOLLOW_LIMIT, FOLLOW_LIMIT_MESSAGE, followSortKey, followTarget, loadFollows, writeFollow } from "../src/lib/site";
import { amplifyServerEnvLines, mergeEnvFile, quoteEnvValue } from "../scripts/write-amplify-server-env.mjs";
import { getCandidate, getCandidateFilings, getFreshness, getRace, getRaces, postAuthSignIn, postCorrection, postFollows, putAdminCopy, type ApiDeps } from "../src/lib/api";
import { middleware } from "../src/middleware"; import { FORM2_SCOPE_NOTE, type IngestWatermark } from "../src/lib/model";
import { MemoryVoterRepository } from "../src/lib/store";

test("account merge writes only missing targets, clears merged device keys once, and stops on limit", async (t) => {
  const state = followTarget("state-OH"); const race = followTarget("2026-senate-KY"); const person = followTarget("person"); const deviceQueue = [state, race, race, person]; const writes: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    equal(url, "/api/v1/me/follows"); if (!options.method) return Response.json({ follows: [state] }); const target = JSON.parse(String(options.body)); writes.push([options.method, target]); return new Response(null, { status: target.targetType === "candidate" ? 409 : 200 });
  });
  const merged: string[] = []; const result = await loadFollows( () => [...deviceQueue], new AbortController().signal, (item) => { const key = deviceKey(item); merged.push(key); for (let i = deviceQueue.length - 1; i >= 0; i--) { if (deviceKey(deviceQueue[i]) === key) deviceQueue.splice(i, 1); } } );
  deepEqual(result, { follows: [state, race], error: FOLLOW_LIMIT_MESSAGE }); equal(merged.includes("state-OH"), true); equal(merged.includes("2026-senate-KY"), true); equal(merged.includes("person"), false); deepEqual(deviceQueue, [person]); equal(await writeFollow(state, false), null);
  deepEqual(writes, [["PUT", race], ["PUT", person], ["DELETE", state]]);
});
test("Google callback requires the browser state, honors basePath on cookies, and clears cookies on all redirects", async (t) => {
  const env = { ...process.env }; t.after(() => { process.env = env; }); process.env = { ...env, COGNITO_GOOGLE: "true", COGNITO_DOMAIN: "login.example.org", COGNITO_CLIENT_ID: "client", COGNITO_USER_POOL_ID: "pool" }; const origin = "https://example.org/sign-in/google";
  const response = start(new Request(origin + "/start?returnTo=/states/oh")); const state = response.cookies.get("candate_oauth_state")!; match(state.value, /^[\w-]{32}$/); equal(new URL(response.headers.get("location")!).searchParams.get("state"), state.value);
  assert.ok(state.httpOnly && state.secure && state.sameSite === "lax" && state.maxAge === 600); equal(response.cookies.get("candate_oauth_return")?.value, "/states/oh"); const other = start(new Request(origin + "/start?returnTo=https://example.org")); assert.notEqual(other.cookies.get(state.name)?.value, state.value);
  equal(other.cookies.get("candate_oauth_return")?.maxAge, 0); const log = t.mock.method(console, "error", () => {}); const exchange = t.mock.method(globalThis, "fetch", async () => Response.json({ id_token: "id", refresh_token: "refresh" })); const save = t.mock.fn(); t.mock.method(headers, "cookies", async () => ({ set: save }));
  for (const value of ["", "short", "a".repeat(32), state.value]) {
    const request = new NextRequest(origin + "?code=private&state=" + value); request.cookies.set(state.name, state.value); request.cookies.set("candate_oauth_return", "/states/oh"); const result = await callback(request); const location = new URL(result.headers.get("location")!);
    if (value === state.value) equal(location.pathname, "/states/oh"); else { equal(location.pathname, "/sign-in"); equal(location.searchParams.get("error"), "google"); equal(location.searchParams.get("returnTo"), "/states/oh"); deepEqual(log.mock.calls.at(-1)?.arguments, ["google sign-in failed:", "invalid_state"]); }
    for (const name of [state.name, "candate_oauth_return"]) { match(result.headers.get("set-cookie")!, new RegExp(name + "=; Path=/sign-in/google; Max-Age=0")); }
  }
  equal(exchange.mock.callCount(), 1); equal(save.mock.callCount(), 2); process.env.NEXT_PUBLIC_BASE_PATH = "/vote"; const prefixed = start(new Request("https://example.org/vote/sign-in/google/start?returnTo=/states/oh")); match(prefixed.headers.get("set-cookie")!, /Path=\/vote\/sign-in\/google/);
  const prefixedCallback = await callback(new NextRequest("https://example.org/vote/sign-in/google?error=access_denied")); match(prefixedCallback.headers.get("set-cookie")!, /Path=\/vote\/sign-in\/google; Max-Age=0/);
});

test("the shared follow write enforces the race and candidate quota even with email alerts disabled", async (t) => {
  const topic = process.env.THEVOTE_ALERTS_TOPIC_ARN; delete process.env.THEVOTE_ALERTS_TOPIC_ARN; t.after(() => { if (topic !== undefined) process.env.THEVOTE_ALERTS_TOPIC_ARN = topic; }); const userId = "follow-limit-user";
  const rows = new Map(Array.from({ length: FOLLOW_LIMIT - 1 }, (_, index) => { const targetType = index % 2 === 0 ? "race" : "candidate"; const targetId = `target-${index}`; return [followSortKey(targetType, targetId), { targetType, targetId, createdAt: "2026-11-22T00:00:00Z" }]; })); let locked = false;
  t.mock.method(DynamoDBDocumentClient.prototype, "send", async (command: DeleteCommand | PutCommand | QueryCommand) => {
    if (command instanceof PutCommand && command.input.Item?.sk === "ALERT_LOCK") { match(command.input.ConditionExpression ?? "", /attribute_not_exists/); if (locked) throw Object.assign(new Error("locked"), { name: "ConditionalCheckFailedException" }); locked = true; return {}; }
    assert.ok(locked); if (command instanceof QueryCommand) { equal(command.input.ConsistentRead, true); return { Items: [...rows.values()] }; }
    if (command instanceof PutCommand) rows.set(command.input.Item?.sk, command.input.Item as { targetType: string; targetId: string; createdAt: string }); if (command instanceof DeleteCommand) { if (command.input.Key?.sk === "ALERT_LOCK") locked = false; else rows.delete(command.input.Key?.sk); }
    return {};
  });
  const save = (targetType: string, targetId: string) => changeFollow(userId, { targetType, targetId }, false); const first = save("candidate", "last-slot"); await assert.rejects(save("race", "over-limit"), { name: "ConditionalCheckFailedException" }); equal(await first, "ok"); equal(await save("race", "over-limit"), "follow_limit");
  equal(await save("candidate", "other-candidate"), "follow_limit"); equal(await save("candidate", "last-slot"), "ok"); equal(await save("jurisdiction", "KY"), "ok"); equal(await changeFollow(userId, { targetType: "candidate", targetId: "last-slot" }, true), "ok"); equal(await save("race", "over-limit"), "ok");
});
describe("Cookie refresh", () => {
  function token(exp: unknown) { return `header.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.signature`; }
  test("refresh needs a refresh cookie and an absent, unreadable, or nearly expired ID token", () => {
    equal(shouldRefresh(undefined, undefined, 100), false); equal(shouldRefresh(undefined, "refresh", 100), true); equal(shouldRefresh("header.!.signature", "refresh", 100), true); equal(shouldRefresh(token("200"), "refresh", 100), true); equal(shouldRefresh(token(99), "refresh", 100), true);
    equal(shouldRefresh(token(160), "refresh", 100), true); equal(shouldRefresh(token(161), "refresh", 100), false);
  });
  test("session cookies are secure and refresh lasts 30 days", () => { deepEqual(sessionCookie, { httpOnly: true, secure: true, sameSite: "lax", path: "/" }); equal(ID_MAX_AGE, 3600); equal(REFRESH_MAX_AGE, 2_592_000); });
  test("middleware clears the refresh cookie only when Cognito rejects the token", async (t) => {
    for (const name of ["COGNITO_USER_POOL_ID", "COGNITO_CLIENT_ID"]) { const previous = process.env[name]; process.env[name] = "test"; t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; }); }
    const fetch = t.mock.method(globalThis, "fetch");
    const cases = [ { name: "timeout", failure: new DOMException("Timed out", "TimeoutError"), clear: false }, { name: "network failure", failure: new TypeError("fetch failed"), clear: false }, { name: "5xx", status: 503, body: { error: "invalid_grant" }, clear: false }, { name: "throttling", status: 400, body: { __type: "TooManyRequestsException" }, clear: false }, { name: "invalid grant", status: 400, body: { error: "invalid_grant" }, clear: true }, { name: "Cognito authorization error", status: 400, body: { __type: "com.amazonaws.cognito#NotAuthorizedException" }, clear: true }, { name: "revoked token", status: 400, body: { message: "Refresh token has been revoked" }, clear: true }, ];
    for (const { name, failure, status, body, clear } of cases) {
      fetch.mock.mockImplementationOnce(async () => { if (failure) throw failure; return Response.json(body, { status }); }); const request = new NextRequest("https://voter.example/", { headers: { cookie: `${REFRESH_COOKIE}=refresh; ${ID_COOKIE}=stale` } }); const response = await middleware(request);
      equal(response.cookies.get(ID_COOKIE)?.maxAge, 0, name); equal(response.cookies.get(REFRESH_COOKIE)?.maxAge, clear ? 0 : undefined, name); equal(request.cookies.get(REFRESH_COOKIE)?.value, clear ? undefined : "refresh", name);
    }
  });
});
const request = (headers = {}) => new Request("https://vote.example/", { method: "POST", headers, body: JSON.stringify({ note: "Check date" }) });
test("writes require same origin and JSON before authentication", async () => {
  for (const write of [postAuthSignIn, postFollows, putAdminCopy]) {
    for (const origin of ["https://evil.example", ""]) {
      const response = await write(request({ "content-type": "application/json", ...origin && { origin } }));
      equal(response.status, 403);
      equal(response.headers.get("set-cookie"), null);
    }
    equal((await write(request({ origin: "https://vote.example" }))).status, 415);
  }
});
test("corrections use a named daily bucket and fail closed on limiter errors", async () => {
  const perIp = { take: () => ({ ok: true as const }) };
  const daily = { take(key: string) { equal(key, "corrections-daily"); return perIp.take(); } };
  const broken = { take() { throw Error(); } };
  const save = async () => undefined;
  equal((await (await postCorrection(request(), { perIp, daily, save })).json()).stored, true);
  for (const limits of [{ perIp: broken, daily }, { perIp, daily: broken }]) {
    const response = await postCorrection(request(), { ...limits, save });
    equal(response.status, 503);
    assert.ok((await response.json()).error);
  }
});


const memoryRepo = () => new MemoryVoterRepository();
const freshRequest = () => new Request("https://voter.example/api/v1/freshness", { headers: { authorization: "Bearer test-key" } });
const KEY = "test-key";
function freshnessBody(watermark: IngestWatermark | null) { return { version: 1, watermark, scope: "fec-efile-form2", filingsSoFarOnly: true, scopeNote: FORM2_SCOPE_NOTE, refreshedAt: watermark?.updatedAt ?? null }; }
const updatedAt = "2026-10-26T05:00:00.000Z";
const now = new Date("2026-10-26T12:00:00.000Z");
function deps(repo: MemoryVoterRepository, env: Record<string, string | undefined> = {}): ApiDeps { return { env: { CANDATE_API_KEY: KEY, ...env }, now, repository: () => repo }; }
test("api routes return 401 without a key and do not read the repository", async () => {
  const calls = deps(memoryRepo(), { CANDATE_API_KEY: KEY }); calls.repository = () => { throw new Error("repository should not be called"); }; const fresh = await getFreshness(new Request("https://voter.example/api/v1/freshness"), calls); const list = await getRaces(new Request("https://voter.example/api/v1/races"), calls);
  const race = await getRace(new Request("https://voter.example/api/v1/races/2026-senate-CA"), "2026-senate-CA", calls); const person = await getCandidate(new Request("https://voter.example/api/v1/candidates/S0CA00123"), "S0CA00123", calls);
  const filings = await getCandidateFilings(new Request("https://voter.example/api/v1/candidates/S0CA00123/filings"), "S0CA00123", calls);
  for (const response of [fresh, list, race, person, filings]) { equal(response.status, 401); equal(response.headers.get("www-authenticate"), 'Bearer realm="candate"'); deepEqual(await response.json(), { error: "unauthorized" }); equal(response.headers.get("cache-control"), "no-store"); }
});
test("a wrong key, a non-bearer scheme, and a missing server key are 401", async () => {
  const repo = memoryRepo(); const cases: [Record<string, string>, string?][] = [ [{ authorization: "Bearer other-key" }], [{ "x-api-key": "other-key" }], [{ authorization: "Basic abc", "x-api-key": KEY }], [{ authorization: `Bearer ${KEY}`, "x-api-key": "other-key" }], [{ authorization: "Bearer test-key" }, "  "] ];
  for (const [headers, key = KEY] of cases) { const request = new Request("https://voter.example/api/v1/freshness", { headers }); equal((await getFreshness(request, deps(repo, { CANDATE_API_KEY: key }))).status, 401); }
});
test("bearer and x-api-key both authorize a freshness read", async () => {
  const repo = memoryRepo(); const watermark: IngestWatermark = { source: "fec-efile-form2", lastLoadTimestamp: "2026-10-26 04:12:03", lastRunAt: updatedAt, lastStatus: "success", lastError: null, pagesFetched: 3, filingsUpserted: 12, skipped: 1, updatedAt }; await repo.saveWatermark(watermark);
  const bearer = await getFreshness( new Request("https://voter.example/api/v1/freshness", { headers: { authorization: `bearer ${KEY}` } }), deps(repo) ); equal(bearer.status, 200); deepEqual(await bearer.json(), freshnessBody(watermark));
  const apiKey = await getFreshness(new Request("https://voter.example/api/v1/freshness", { headers: { "x-api-key": KEY } }), deps(repo)); equal(apiKey.status, 200); deepEqual(await apiKey.json(), freshnessBody(watermark)); const empty = await getFreshness(freshRequest(), deps(memoryRepo()));
  equal(empty.status, 200); deepEqual(await empty.json(), freshnessBody(null));
});
test("a table failure returns 503", async () => { const response = await getFreshness(freshRequest(), { env: { CANDATE_API_KEY: KEY }, repository: () => { throw new Error("dynamo down"); } }); equal(response.status, 503); deepEqual(await response.json(), { error: "unavailable" }); });
test("amplify server env copy allowlists the API key and drops the FEC key", () => {
  deepEqual( amplifyServerEnvLines({ CANDATE_TABLE_NAME: "candate-voter", CANDATE_API_KEY: "test-key-#1", CANDATE_CYCLES: "", AWS_REGION: "us-east-1", NEXT_PUBLIC_BASE_PATH: "/voter", FEC_API_KEY: "should-not-be-written", PATH: "/usr/bin" }), ["CANDATE_TABLE_NAME=candate-voter", 'CANDATE_API_KEY="test-key-#1"', "AWS_REGION=us-east-1", "NEXT_PUBLIC_BASE_PATH=/voter"], );
  equal(quoteEnvValue("ab$cd"), '"ab\\$cd"'); assert.throws(() => amplifyServerEnvLines({ CANDATE_API_KEY: "line\nbreak" }), /single-line/);
  const merged = mergeEnvFile( 'OTHER=kept\nNEXT_PUBLIC_BASE_PATH="/stale"\nCANDATE_API_KEY="old"\nFEC_API_KEY="secret"\n', ["CANDATE_TABLE_NAME=candate-voter", 'CANDATE_API_KEY="new"', "NEXT_PUBLIC_BASE_PATH=/voter"] ); match(merged, /^OTHER=kept$/m); match(merged, /^NEXT_PUBLIC_BASE_PATH=\/voter$/m);
  equal(merged.includes("stale"), false); match(merged, /CANDATE_API_KEY="new"/); equal(merged.includes("old"), false); equal(merged.includes("FEC_API_KEY"), false); equal(merged.includes("secret"), false);
});
const endpoints = {
  GET: ["health", "compare", "auth/session", "v1/races", "v1/races/[raceId]", "v1/lookup/zip", "v1/candidates/[candidateId]", "v1/candidates/[candidateId]/filings", "v1/freshness"],
  POST: ["alerts/dispatch", "admin/checks", "admin/corrections", "auth/sign-up", "auth/sign-out", "auth/sign-in", "chat", "corrections"],
  PUT: ["alerts/email", "admin/copy"], "GET PUT": ["v1/me/preferences", "news/feed"], "DELETE GET PUT": ["v1/me/follows"], "POST PUT": ["admin/media"], "DELETE GET POST": ["follows"]
};
for (const [methods, paths] of Object.entries(endpoints)) for (const path of paths) test(`/api/${path} supports ${methods}`, async () => {
  const handlers = await import(`../src/app/api/${path}/route.ts`);
  deepEqual(Object.keys(handlers).filter(key => /^[A-Z]+$/.test(key) && typeof handlers[key] === "function").sort(), methods.split(" "));
});
