import { DeleteCommand, DynamoDBDocumentClient, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import headers from "next/headers";
import { NextRequest } from "next/server";
import assert, { deepEqual, equal, match } from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import test, { describe } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GET as getFollows } from "../src/app/api/v1/me/follows/route";
import { GET as getPreferences, PUT as putPreferences } from "../src/app/api/v1/me/preferences/route";
import { GET as callback } from "../src/app/sign-in/google/route";
import { GET as start } from "../src/app/sign-in/google/start/route";
import { AccountPanel } from "../src/components/site/AccountPanel";
import { FollowButton } from "../src/components/tv/client/Follow";
import { accountRoute, meUser } from "../src/lib/api/http";
import { followReturnPath, ID_COOKIE, ID_MAX_AGE, isAdmin, passwordError, REFRESH_COOKIE, REFRESH_MAX_AGE, sessionCookie, shouldRefresh } from "../src/lib/auth/index";
import { deviceKey, FOLLOW_LIMIT, FOLLOW_LIMIT_MESSAGE, followSortKey, followTarget, loadFollows, userPartition, writeFollow } from "../src/lib/users/follow-keys";
import { changeFollow } from "../src/lib/users/index";
import { middleware } from "../src/middleware";

test("account writes reject malformed JSON and log unexpected failures", async t => {
  const log = t.mock.method(console, "error", () => {}); const write = accountRoute("savePreferences", async () => { throw new Error("write failed"); }, true, async () => ({ sub: "test" })); const request = (body: string) => new Request("https:account.example", { method: "PUT", headers: { "Content-Type": "application/json" }, body, });
  equal((await write(request("{"))).status, 400); equal(log.mock.callCount(), 0); equal((await write(request("{}"))).status, 503); match(String(log.mock.calls[0].arguments), /savePreferences.*write failed/);
});

test("device keys round trip with legacy inference, lowercase jurisdictions, and explicit types", () => {
  for (const [key, targetType, targetId] of [ ["state-OH", "jurisdiction", "OH"], ["2026-senate-KY", "race", "2026-senate-KY"], ["2026-house-OH-01", "race", "2026-house-OH-01"], ["H0OH01001", "candidate", "H0OH01001"] ]) { const target = followTarget(key); deepEqual(target, { targetType, targetId }); equal(deviceKey(target), key); }
  const lower = followTarget("state-ky", "jurisdiction"); deepEqual(lower, { targetType: "jurisdiction", targetId: "KY" }); equal(deviceKey(lower), "state-KY"); deepEqual(followTarget("oh", "jurisdiction"), { targetType: "jurisdiction", targetId: "OH" }); equal(followTarget("local-id", "race").targetType, "race");
});
test("account merge writes only missing targets, clears merged device keys once, and stops on limit", async (t) => {
  const state = followTarget("state-OH"); const race = followTarget("2026-senate-KY"); const person = followTarget("person"); const deviceQueue = [state, race, race, person]; const writes: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    equal(url, "/api/v1/me/follows"); if (!options.method) return Response.json({ follows: [state] }); const target = JSON.parse(String(options.body)); writes.push([options.method, target]); return new Response(null, { status: target.targetType === "candidate" ? 409 : 200 });
  });
  const merged: string[] = []; const result = await loadFollows( () => [...deviceQueue], new AbortController().signal, (item) => { const key = deviceKey(item); merged.push(key); for (let i = deviceQueue.length - 1; i >= 0; i--) { if (deviceKey(deviceQueue[i]) === key) deviceQueue.splice(i, 1); } } );
  deepEqual(result, { follows: [state, race], error: FOLLOW_LIMIT_MESSAGE }); equal(merged.includes("state-OH"), true); equal(merged.includes("2026-senate-KY"), true); equal(merged.includes("person"), false); deepEqual(deviceQueue, [person]); equal(await writeFollow(state, false), null);
  deepEqual(writes, [["PUT", race], ["PUT", person], ["DELETE", state]]);
});
test("one-time merge does not leak follows to a second account after clearing merged keys", async (t) => {
  const race = followTarget("2026-senate-KY"); const deviceQueue = [race]; let puts = 0; t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => { if (!options.method) return Response.json({ follows: [] }); puts += 1; return new Response(null, { status: 200 }); });
  const clear = (item: ReturnType<typeof followTarget>) => { const key = deviceKey(item); for (let i = deviceQueue.length - 1; i >= 0; i--) { if (deviceKey(deviceQueue[i]) === key) deviceQueue.splice(i, 1); } }; await loadFollows(() => [...deviceQueue], new AbortController().signal, clear);
  await loadFollows(() => [...deviceQueue], new AbortController().signal, clear); equal(puts, 1); equal(deviceQueue.length, 0);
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

test("follow keys and password validation stay explicit", () => {
  equal(userPartition("abc"), "USER#abc"); equal(followSortKey("jurisdiction", "KY"), "FOLLOW#jurisdiction#KY"); equal(passwordError("short"), "Use at least 12 characters."); equal(passwordError("longenoughpassword"), "Use upper case, lower case, and a number."); equal(passwordError("Longenough12"), null);
});
test("watchlist can remove follows and separately update email alerts", () => {
  Object.assign(globalThis, { React }); const targetId = "2026-senate-KY"; const label = "Kentucky Senate";
  const html = renderToStaticMarkup(React.createElement(AccountPanel, { email: "voter@example.org", states: {}, follows: [{ userId: "abc", targetType: "race", targetId, label, createdAt: "2026-11-01T00:00:00Z" }], emailEnabled: false, loadError: false })); match(html, /href="\/races\/2026-senate-KY"/);
  match(html, /aria-label="Remove Kentucky Senate"/); match(html, /aria-pressed="false"[^>]*>Email me about what I follow/); const follow = renderToStaticMarkup(React.createElement(FollowButton, { id: targetId, name: label })); match(follow, /aria-pressed="false"/); match(follow, />Follow</);
});
test("admin review requires the exact Cognito admin group", () => {
  const matchingEmail = { email: "owner@example.com" }; equal(isAdmin({ groups: ["admin", "us-east-1_xxx_Google"] }), true); equal(isAdmin({ groups: ["us-east-1_xxx_Google", "Admin"] }), false); equal(isAdmin({ ...matchingEmail, groups: [] }), false); equal(isAdmin(matchingEmail as { email: string; groups?: string[] }), false);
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

describe("Cognito sessions", () => {
  const origin = "https://voter.example"; const pool = "us-east-1_PlatformTest"; const clientId = "platform-test"; const sub = "account-uuid"; function request(path: string, params?: RequestInit) { return new Request(`${origin}/api/v1/me/${path}`, params); }
  test("me routes verify Cognito ID and access JWTs for the configured app client and isolate account reads", async (t) => {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 }); const encode = (claims: object) => Buffer.from(JSON.stringify(claims)).toString("base64url");
    function jwt(claims: object) { const data = `${encode({ alg: "RS256", kid: "test" })}.${encode({ iss: `https://cognito-idp.us-east-1.amazonaws.com/${pool}`, sub, exp: Math.floor(Date.now() / 1000) + 60, ...claims })}`; return `${data}.${sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url")}`; }
    const previous = { COGNITO_USER_POOL_ID: process.env.COGNITO_USER_POOL_ID, COGNITO_CLIENT_ID: process.env.COGNITO_CLIENT_ID }; process.env.COGNITO_USER_POOL_ID = pool; process.env.COGNITO_CLIENT_ID = clientId;
    t.after(() => { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }); const create = CognitoJwtVerifier.create.bind(CognitoJwtVerifier);
    t.mock.method(CognitoJwtVerifier, "create", (settings: Parameters<typeof create>[0]) => {
      deepEqual(settings, { userPoolId: pool, clientId, tokenUse: null }); const verifier = create(settings); verifier.cacheJwks({ keys: [{ ...publicKey.export({ format: "jwk" }), kty: "RSA", kid: "test", alg: "RS256", use: "sig" }] }, pool); return verifier;
    });
    let reads = 0; t.mock.method(DynamoDBDocumentClient.prototype, "send", async (command: { input: { Key?: { pk?: string }; ExpressionAttributeValues?: Record<string, unknown> } }) => { reads += 1; equal(command.input.Key?.pk ?? command.input.ExpressionAttributeValues?.[":pk"], `USER#${sub}`); return {}; });
    const auth = (token: string) => ({ headers: { authorization: `Bearer ${token}` } }); const id = jwt({ token_use: "id", aud: clientId }); const access = jwt({ token_use: "access", client_id: clientId }); deepEqual(await (await getFollows(request("follows", auth(access)))).json(), { version: 1, follows: [] });
    deepEqual(await (await getPreferences(request("preferences", auth(id)))).json(), { version: 1, preferences: { geography: null, issues: null } }); equal((await getFollows(request("follows", auth(jwt({ token_use: "access", client_id: "another-client" }))))).status, 401);
    equal((await getPreferences(request("preferences", auth(jwt({ token_use: "id", aud: clientId, exp: 1 }))))).status, 401); equal((await putPreferences(request("preferences", { ...auth("invalid"), method: "PUT" }))).status, 401); equal(reads, 2);
  });
  test("me auth uses the existing verified web session and requires same-origin cookie writes", async () => {
    const user = { sub, email: "person@example.test", emailVerified: true, groups: [] }; const cookie = async () => user; equal(await meUser(request("preferences"), cookie), user); equal(await meUser(request("preferences", { method: "PUT", headers: { origin } }), cookie), user);
    equal(await meUser(request("preferences", { method: "PUT", headers: { origin: "https://other.example" } }), cookie), null); equal(await meUser(request("preferences"), async () => null), null); equal(await meUser(request("preferences", { headers: { authorization: "Bearer invalid" } }), cookie, async () => null), null);
    equal(followReturnPath("/races/2026-senate-KY"), "/races/2026-senate-KY"); equal(followReturnPath("//other.example"), null); equal(followReturnPath("/candidates/%2e%2e%2faccount"), null);
  });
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
