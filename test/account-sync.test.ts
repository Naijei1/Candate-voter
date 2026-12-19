import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET as start } from "../src/app/sign-in/google/start/route";
import { GET as callback } from "../src/app/sign-in/google/route";
import headers from "next/headers";
import { deviceKey, followTarget, loadFollows, writeFollow } from "../src/lib/users/follow-keys";
import { FOLLOW_LIMIT_MESSAGE } from "../src/lib/users/follows";

test("device keys round trip with legacy inference, lowercase jurisdictions, and explicit types", () => {
  for (const [key, targetType, targetId] of [
    ["state-OH", "jurisdiction", "OH"],
    ["2026-senate-KY", "race", "2026-senate-KY"],
    ["2026-house-OH-01", "race", "2026-house-OH-01"],
    ["H0OH01001", "candidate", "H0OH01001"],
  ]) {
    const target = followTarget(key);
    assert.deepEqual(target, { targetType, targetId });
    assert.equal(deviceKey(target), key);
  }
  const lower = followTarget("state-ky", "jurisdiction");
  assert.deepEqual(lower, { targetType: "jurisdiction", targetId: "KY" });
  assert.equal(deviceKey(lower), "state-KY");
  assert.deepEqual(followTarget("oh", "jurisdiction"), { targetType: "jurisdiction", targetId: "OH" });
  assert.equal(followTarget("local-id", "race").targetType, "race");
});

test("account merge writes only missing targets, clears merged device keys once, and stops on limit", async (t) => {
  const state = followTarget("state-OH");
  const race = followTarget("2026-senate-KY");
  const person = followTarget("person");
  const deviceQueue = [state, race, race, person];
  const writes: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "/api/v1/me/follows");
    if (!options.method) return Response.json({ follows: [state] });
    const target = JSON.parse(String(options.body));
    writes.push([options.method, target]);
    return new Response(null, { status: target.targetType === "candidate" ? 409 : 200 });
  });
  const merged: string[] = [];
  const result = await loadFollows(
    () => [...deviceQueue],
    new AbortController().signal,
    (item) => {
      const key = deviceKey(item);
      merged.push(key);
      for (let i = deviceQueue.length - 1; i >= 0; i--) {
        if (deviceKey(deviceQueue[i]) === key) deviceQueue.splice(i, 1);
      }
    },
  );
  assert.deepEqual(result, { follows: [state, race], error: FOLLOW_LIMIT_MESSAGE });
  assert.equal(merged.includes("state-OH"), true);
  assert.equal(merged.includes("2026-senate-KY"), true);
  assert.equal(merged.includes("person"), false);
  assert.deepEqual(deviceQueue, [person]);
  assert.equal(await writeFollow(state, false), null);
  assert.deepEqual(writes, [["PUT", race], ["PUT", person], ["DELETE", state]]);
});

test("one-time merge does not leak follows to a second account after clearing merged keys", async (t) => {
  const race = followTarget("2026-senate-KY");
  const deviceQueue = [race];
  let puts = 0;
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    if (!options.method) return Response.json({ follows: [] });
    puts += 1;
    return new Response(null, { status: 200 });
  });
  const clear = (item: ReturnType<typeof followTarget>) => {
    const key = deviceKey(item);
    for (let i = deviceQueue.length - 1; i >= 0; i--) {
      if (deviceKey(deviceQueue[i]) === key) deviceQueue.splice(i, 1);
    }
  };
  await loadFollows(() => [...deviceQueue], new AbortController().signal, clear);
  await loadFollows(() => [...deviceQueue], new AbortController().signal, clear);
  assert.equal(puts, 1);
  assert.equal(deviceQueue.length, 0);
});

test("Google callback requires the browser state, honors basePath on cookies, and clears cookies on all redirects", async (t) => {
  const env = { ...process.env };
  t.after(() => { process.env = env; });
  process.env = { ...env, COGNITO_GOOGLE: "true", COGNITO_DOMAIN: "login.example.org", COGNITO_CLIENT_ID: "client", COGNITO_USER_POOL_ID: "pool" };
  const origin = "https://example.org/sign-in/google";
  const response = start(new Request(origin + "/start?returnTo=/states/oh"));
  const state = response.cookies.get("candate_oauth_state")!;
  assert.match(state.value, /^[\w-]{32}$/);
  assert.equal(new URL(response.headers.get("location")!).searchParams.get("state"), state.value);
  assert.ok(state.httpOnly && state.secure && state.sameSite === "lax" && state.maxAge === 600);
  assert.equal(response.cookies.get("candate_oauth_return")?.value, "/states/oh");
  const other = start(new Request(origin + "/start?returnTo=https://example.org"));
  assert.notEqual(other.cookies.get(state.name)?.value, state.value);
  assert.equal(other.cookies.get("candate_oauth_return")?.maxAge, 0);
  const log = t.mock.method(console, "error", () => {});
  const exchange = t.mock.method(globalThis, "fetch", async () => Response.json({ id_token: "id", refresh_token: "refresh" }));
  const save = t.mock.fn();
  t.mock.method(headers, "cookies", async () => ({ set: save }));
  for (const value of ["", "short", "a".repeat(32), state.value]) {
    const request = new NextRequest(origin + "?code=private&state=" + value);
    request.cookies.set(state.name, state.value);
    request.cookies.set("candate_oauth_return", "/states/oh");
    const result = await callback(request);
    const location = new URL(result.headers.get("location")!);
    if (value === state.value) assert.equal(location.pathname, "/states/oh");
    else {
      assert.equal(location.pathname, "/sign-in");
      assert.equal(location.searchParams.get("error"), "google");
      assert.equal(location.searchParams.get("returnTo"), "/states/oh");
      assert.deepEqual(log.mock.calls.at(-1)?.arguments, ["google sign-in failed:", "invalid_state"]);
    }
    for (const name of [state.name, "candate_oauth_return"]) {
      assert.match(result.headers.get("set-cookie")!, new RegExp(name + "=; Path=/sign-in/google; Max-Age=0"));
    }
  }
  assert.equal(exchange.mock.callCount(), 1);
  assert.equal(save.mock.callCount(), 2);

  process.env.NEXT_PUBLIC_BASE_PATH = "/vote";
  const prefixed = start(new Request("https://example.org/vote/sign-in/google/start?returnTo=/states/oh"));
  assert.match(prefixed.headers.get("set-cookie")!, /Path=\/vote\/sign-in\/google/);
  const prefixedCallback = await callback(new NextRequest("https://example.org/vote/sign-in/google?error=access_denied"));
  assert.match(prefixedCallback.headers.get("set-cookie")!, /Path=\/vote\/sign-in\/google; Max-Age=0/);
});

test("SessionProvider guards concurrent follow writes, avoids mirroring account follows to device, and resets on 401/403", () => {
  const provider = readFileSync("src/components/site/SessionProvider.tsx", "utf8");
  assert.match(provider, /pendingRef.current/);
  assert.match(provider, /response.status === 401 || response.status === 403/);
  assert.equal(provider.includes("setSaved("), false);
  assert.equal(provider.includes("clearSavedKey(deviceKey(item))"), true);
});
