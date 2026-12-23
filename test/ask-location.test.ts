import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import test from "node:test";
import React, { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AskChat } from "../src/components/chat";
import { LocationControl, LocationIdle } from "../src/components/tv/client/LocationControl";
import { districtFromPoint } from "../src/lib/actions";
import {
  ASK_PLACE_KEY, applyAccuracy, canShareLocation, chatPlaceContext, connectedCopy, failCopy, locatePlace,
  parseAskPlace, placeFromState, placeFromZip, readAskPlace, requestHasCoords, roundCoord, roundedPoint, writeAskPlace,
} from "../src/lib/askPlace";
import { buildChatRequestBody, resolveEntities, stateMentionedIn } from "../src/lib/chat-client";
import { parseChatRequest, postChat, type ChatDeps } from "../src/lib/chat";
import { pointPlace } from "../src/lib/point";
import { readZip } from "../src/lib/client";
import { MemoryVoterRepository, createRateLimiter } from "../src/lib/store";

Object.assign(globalThis, { React });

function layers(state: string, district: string, name = "119th Congressional Districts") {
  return { [name]: [{ STATE: state, CD120: district }] };
}

function memoryStorage(seed: Record<string, string> = {}) {
  const data = { ...seed };
  return {
    getItem(key: string) { return Object.hasOwn(data, key) ? data[key] : null; },
    setItem(key: string, value: string) { data[key] = value; },
    removeItem(key: string) { delete data[key]; },
    data,
  };
}

function blockedStorage() {
  return {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("blocked"); },
    removeItem() { throw new Error("blocked"); },
  };
}

function geo(result: { latitude: number; longitude: number; accuracy?: number } | { code: number }) {
  return {
    getCurrentPosition(success: (position: { coords: { latitude: number; longitude: number; accuracy?: number } }) => void, error: (error: { code: number }) => void) {
      if ("code" in result) error(result);
      else success({ coords: result });
    },
  };
}

const chatDeps = (repo: MemoryVoterRepository): ChatDeps => ({
  env: { CANDATE_CHAT_ENABLED: "true" },
  now: new Date("2026-10-26T12:00:00.000Z"),
  repository: () => repo,
  converse: async () => { throw new Error("model should not be called"); },
  siteRoot: "https://voter.example",
  dailyLimiter: { take: () => ({ ok: true }) },
  rateLimiter: createRateLimiter({ limit: 20, windowMs: 60_000 }),
});

test("pointPlace maps Ohio, Kentucky, Vermont at-large, and rejects DC, Puerto Rico, empty and malformed rows", () => {
  deepEqual(pointPlace(layers("39", "03")), { ok: true, state: "OH", district: "03" });
  deepEqual(pointPlace(layers("21", "6")), { ok: true, state: "KY", district: "06" });
  deepEqual(pointPlace(layers("50", "00")), { ok: true, state: "VT", district: "00" });
  deepEqual(pointPlace(layers("11", "98")), { ok: false, reason: "outside" });
  deepEqual(pointPlace(layers("72", "00")), { ok: false, reason: "outside" });
  deepEqual(pointPlace({}), { ok: false, reason: "outside" });
  deepEqual(pointPlace(undefined), { ok: false, reason: "unavailable" });
  deepEqual(pointPlace(layers("39", "99")), { ok: true, state: "OH", district: null });
});

test("districtFromPoint skips fetch for bad points, uses no-store, and never logs coordinates", async () => {
  const calls: Array<{ url: string; cache?: RequestCache }> = [];
  const logs: string[] = [];
  const originalFetch = globalThis.fetch;
  const spies = (["log", "info", "warn", "error", "debug"] as const).map(method => {
    const original = console[method];
    console[method] = (...args: unknown[]) => { logs.push(args.map(String).join(" ")); };
    return () => { console[method] = original; };
  });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), cache: init?.cache });
    return new Response(JSON.stringify({ result: { geographies: layers("39", "03") } }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    deepEqual(await districtFromPoint({ latitude: Number.NaN, longitude: -83.00004 }), { ok: false, reason: "unavailable" });
    deepEqual(await districtFromPoint({ latitude: 91, longitude: -83 }), { ok: false, reason: "unavailable" });
    deepEqual(await districtFromPoint({ latitude: 40, longitude: 181 }), { ok: false, reason: "unavailable" });
    equal(calls.length, 0);
    deepEqual(await districtFromPoint({ latitude: 39.9612, longitude: -82.9988 }), { ok: true, state: "OH", district: "03" });
    equal(calls.length, 1);
    equal(calls[0]?.cache, "no-store");
    match(calls[0]?.url ?? "", /geocoding\.geo\.census\.gov/);
    match(calls[0]?.url ?? "", /layers=54/);
    equal(logs.some(line => /39\.9612|-82\.9988|latitude|longitude/.test(line)), false);
  } finally {
    globalThis.fetch = originalFetch;
    for (const restore of spies) restore();
  }
});

test("location helpers round, store, label and keep split ZIP values", () => {
  equal(roundCoord(39.961234), 39.9612);
  deepEqual(roundedPoint(39.96126, -82.99884), { latitude: 39.9613, longitude: -82.9988 });
  equal(connectedCopy({ state: "OH", district: "03" }), "Location connected: Ohio, District 3");
  equal(connectedCopy({ state: "VT", district: "00" }), "Location connected: Vermont, at-large");
  equal(connectedCopy({ state: "OH", district: null }, true), "Ohio (approximate)");
  deepEqual(applyAccuracy({ state: "OH", district: "03" }, 5001), { place: { state: "OH", district: null }, approximate: true });
  deepEqual(applyAccuracy({ state: "OH", district: "03" }, 20), { place: { state: "OH", district: "03" }, approximate: false });
  deepEqual(placeFromZip("43215", { state: "OH", districts: [{ district: "3" }] }), { state: "OH", district: "03", zip: "43215" });
  deepEqual(placeFromZip("40202", { state: "KY", districts: [{ district: "03" }, { district: "06" }] }), { state: "KY", district: null, zip: "40202" });
  deepEqual(placeFromState("oh"), null);
  deepEqual(placeFromState("OH"), { state: "OH", district: null });
  equal(canShareLocation({}, true), false);
  equal(canShareLocation({ geolocation: {} }, false), false);
  equal(failCopy("denied"), "Location is off for this site. Enter a ZIP or pick a state.");
  const store = memoryStorage();
  writeAskPlace({ state: "OH", district: "03" }, store);
  deepEqual(readAskPlace(store), { state: "OH", district: "03" });
  equal(store.data[ASK_PLACE_KEY]?.includes("latitude"), false);
  writeAskPlace(null, store);
  equal(readAskPlace(store), null);
  equal(readAskPlace(blockedStorage()), null);
  writeAskPlace({ state: "OH", district: "03" }, blockedStorage());
  equal(parseAskPlace({ state: "OH", district: "99" }), null);
  equal(parseAskPlace({ state: "DC", district: null }), null);
});

test("locatePlace covers success, denial, timeout, low accuracy and a stale disconnect", async () => {
  let ticket = 1;
  const lookup = async (point: { latitude: number; longitude: number }) => {
    equal(point.latitude, 39.9612);
    equal(point.longitude, -82.9988);
    return { ok: true as const, state: "OH" as const, district: "03" };
  };
  deepEqual(await locatePlace({ ticket: 1, current: () => ticket, geo: geo({ latitude: 39.96123, longitude: -82.99881, accuracy: 12 }), lookup }), {
    ok: true, place: { state: "OH", district: "03" }, approximate: false,
  });
  deepEqual(await locatePlace({ ticket: 1, current: () => ticket, geo: geo({ code: 1 }), lookup }), { ok: false, reason: "denied" });
  deepEqual(await locatePlace({ ticket: 1, current: () => ticket, geo: geo({ code: 3 }), lookup }), { ok: false, reason: "timeout" });
  deepEqual(await locatePlace({
    ticket: 1, current: () => ticket, geo: geo({ latitude: 39.96123, longitude: -82.99881, accuracy: 8000 }), lookup,
  }), { ok: true, place: { state: "OH", district: null }, approximate: true });
  const slow = {
    getCurrentPosition(success: (position: { coords: { latitude: number; longitude: number; accuracy?: number } }) => void) {
      ticket = 2;
      success({ coords: { latitude: 39.96123, longitude: -82.99881, accuracy: 12 } });
    },
  };
  deepEqual(await locatePlace({ ticket: 1, current: () => ticket, geo: slow, lookup }), { ok: false, reason: "stale" });
});

test("ask location UI starts with one button and no ZIP field", () => {
  const idle = renderToStaticMarkup(h(LocationIdle));
  match(idle, /Use my location/);
  match(idle, /Check another area/);
  doesNotMatch(idle, /ZIP/);
  const chat = renderToStaticMarkup(h(AskChat, { prompts: ["Who filed for U.S. Senate in Ohio?"], savedPlace: null }));
  doesNotMatch(chat, /ZIP code \(optional\)/);
  doesNotMatch(chat, /ZIP \(opt\.\)/);
  match(chat, /Ask THE VOTE/);
});

test("connected location markup names the place and keeps Change and Disconnect", () => {
  const place = {
    place: { state: "OH" as const, district: "03" }, approximate: false, fallback: false, locating: false, pendingZip: false,
    error: null, status: "Location connected", zipRef: { current: null }, statusRef: { current: null }, locateRef: { current: null },
    locate() {}, disconnect() {}, change() {}, applyZip() {}, applyState() {}, openFallback() {},
  };
  const html = renderToStaticMarkup(h(LocationControl, { place: place as never }));
  match(html, /Location connected: Ohio, District 3/);
  match(html, />Change</);
  match(html, />Disconnect</);
  doesNotMatch(html, /ZIP code/);
});

test("chat accepts a matching district, rejects a lone or mismatched district, and lets a named state override", async () => {
  equal(parseChatRequest({ message: "Who represents me?", district: "03" }).ok, false);
  equal(parseChatRequest({ message: "Who represents me?", state: "OH", district: "99" }).ok, false);
  equal(parseChatRequest({ message: "Who represents me?", state: "OH", district: "3" }).ok, false);
  const parsed = parseChatRequest({ message: "Who represents me?", state: "OH", district: "03" });
  ok(parsed.ok);
  if (parsed.ok) deepEqual(parsed.value.districts, ["03"]);
  const named = resolveEntities("Who filed for U.S. Senate in Texas?", { state: "OH", districts: ["03"] });
  equal(named.state, "TX");
  equal(named.districts, undefined);
  const kept = resolveEntities("Who is my representative?", { state: "OH", districts: ["03"] });
  equal(kept.state, "OH");
  deepEqual(kept.districts, ["03"]);
  const built = buildChatRequestBody({ message: "Who is my representative?", state: "OH", district: "03" });
  ok(built.ok);
  if (built.ok) {
    equal(built.body.district, "03");
    equal(built.body.state, "OH");
    equal(requestHasCoords(built.body), false);
    equal("latitude" in built.body, false);
    equal("longitude" in built.body, false);
  }
  const zipBody = buildChatRequestBody({ message: "Who is on my ballot?", state: "KY", zip: "40202", district: "03" });
  ok(zipBody.ok);
  if (zipBody.ok) equal(zipBody.body.district, undefined);
  deepEqual(chatPlaceContext({
    message: "Who filed for U.S. Senate in Texas?",
    saved: { state: "OH", district: "03" },
    mentioned: stateMentionedIn,
    zipIn: text => readZip(text.match(/\b(\d{5})\b/)?.[1]),
  }), { state: "TX" });
  const repo = new MemoryVoterRepository();
  const mismatch = await postChat(new Request("https://voter.example/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
    body: JSON.stringify({ message: "Who is my representative?", state: "OH", district: "99" }),
  }), chatDeps(repo));
  equal(mismatch.status, 400);
  const lone = await postChat(new Request("https://voter.example/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.11" },
    body: JSON.stringify({ message: "Who is my representative?", district: "03" }),
  }), chatDeps(repo));
  equal(lone.status, 400);
});
