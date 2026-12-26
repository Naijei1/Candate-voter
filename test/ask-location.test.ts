import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React, { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AskChat } from "../src/components/chat";
import { LocationControl, LocationIdle } from "../src/components/tv/client/LocationControl";
import { districtFromPoint } from "../src/lib/actions";
import {
  ASK_PLACE_KEY, applyAccuracy, applyPlaceFocus, canShareLocation, chatPlaceContext, connectedCopy, districtMentionedIn,
  failCopy, locatePlace, parseAskPlace, PLACE_COPY, placeFromChat, placeFromState, placeFromZip, placeLabel, readAskPlace, requestHasCoords, roundCoord, roundedPoint, urlAreaCopy, writeAskPlace,
} from "../src/lib/askPlace";
import { buildChatRequestBody, resolveEntities, stateMentionedIn } from "../src/lib/chat-client";
import { empty, sendTurn } from "../src/lib/chat-hooks";
import copy from "../data/copy.json";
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
  equal(placeLabel({ state: "OH", district: "03" }), "Ohio, District 3");
  equal(placeLabel({ state: "OH", district: null }), "Ohio");
  deepEqual(applyAccuracy({ state: "OH", district: "03" }, 5001), { place: { state: "OH", district: null, approximate: true }, approximate: true });
  deepEqual(applyAccuracy({ state: "OH", district: "03" }, 20), { place: { state: "OH", district: "03" }, approximate: false });
  deepEqual(placeFromZip("43215", { state: "OH", districts: [{ district: "3" }] }), { state: "OH", district: "03", zip: "43215" });
  deepEqual(placeFromZip("40202", { state: "KY", districts: [{ district: "03" }, { district: "06" }] }), { state: "KY", district: null, zip: "40202" });
  deepEqual(placeFromState("oh"), null);
  deepEqual(placeFromState("OH"), { state: "OH", district: null });
  equal(canShareLocation({}, true), false);
  equal(canShareLocation({ geolocation: {} }, false), false);
  equal(failCopy("denied"), "Location is off. Ask with your ZIP instead.");
  const store = memoryStorage();
  writeAskPlace({ state: "OH", district: "03" }, store);
  deepEqual(readAskPlace(store), { state: "OH", district: "03" });
  writeAskPlace({ state: "OH", district: null, approximate: true }, store);
  deepEqual(readAskPlace(store), { state: "OH", district: null, approximate: true });
  equal(connectedCopy({ state: "OH", district: null, approximate: true }), "Ohio (approximate)");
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
  }), { ok: true, place: { state: "OH", district: null, approximate: true }, approximate: true });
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
  match(idle, /Use location/);
  doesNotMatch(idle, /Set your area/);
  doesNotMatch(idle, /Check another area/);
  equal((idle.match(/<button/g) ?? []).length, 1);
  doesNotMatch(idle, /ZIP/);
  doesNotMatch(idle, /state-pick-ask|Choose a state|spm/);
  const chat = renderToStaticMarkup(h(AskChat, { prompts: ["Who filed for U.S. Senate in Ohio?"], savedPlace: null }));
  doesNotMatch(chat, /ZIP code \(optional\)/);
  doesNotMatch(chat, /ZIP \(opt\.\)/);
  match(chat, /Ask THE VOTE/);
});

test("connected location markup names the place and offers Clear", () => {
  const place = {
    place: { state: "OH" as const, district: "03" }, approximate: false, locating: false,
    error: null, status: "Location connected", statusRef: { current: null }, locateRef: { current: null },
    locate() {}, disconnect() {}, connect() {}, refresh() {},
  };
  const html = renderToStaticMarkup(h(LocationControl, { place: place as never }));
  match(html, /Location connected: Ohio, District 3/);
  doesNotMatch(html, />Change</);
  match(html, /aria-label="Clear location"/);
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
  const namedDistrict = resolveEntities("Who is running for U.S. House in Ohio District 5?", { state: "OH", districts: ["03"] });
  equal(namedDistrict.state, "OH");
  deepEqual(namedDistrict.districts, ["05"]);
  equal(namedDistrict.raceId, "2026-house-OH-05");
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
  deepEqual(chatPlaceContext({
    message: "Who is running for U.S. House in Ohio District 5?",
    saved: { state: "OH", district: "03" },
    mentioned: stateMentionedIn,
    zipIn: text => readZip(text.match(/\b(\d{5})\b/)?.[1]),
  }), { state: "OH", district: "05" });
  deepEqual(chatPlaceContext({
    message: "Who is my representative?",
    saved: { state: "OH", district: "03" },
    pageState: "TX",
    mentioned: stateMentionedIn,
    zipIn: text => readZip(text.match(/\b(\d{5})\b/)?.[1]),
  }), { state: "TX" });
  equal(districtMentionedIn("Who is running for U.S. House in Ohio District 5?", "OH"), "05");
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

test("privacy copy explains Use location and session-only storage", () => {
  ok(copy.privacy.includes("If you choose Use location, your browser sends your approximate location through our server to the U.S. Census Bureau to find your state and district. We do not store it. Your state and district stay in this browser tab until you clear your location or close the tab."));
});

test("focus waits for the rendered target and retries when the node is missing", () => {
  const hits: string[] = [];
  equal(applyPlaceFocus("status", { status: null, locate: { focus() { hits.push("locate"); } } }), "status");
  equal(applyPlaceFocus("status", { status: { focus() { hits.push("status"); } } }), null);
  equal(applyPlaceFocus("locate", { locate: { focus() { hits.push("locate"); } } }), null);
  deepEqual(hits, ["status", "locate"]);
  const source = readFileSync(new URL("../src/lib/usePlace.ts", import.meta.url), "utf8");
  match(source, /applyPlaceFocus/);
  match(source, /useEffect/);
  doesNotMatch(source, /queueMicrotask/);
  const entry = readFileSync(new URL("../src/components/tv/client/AskEntry.tsx", import.meta.url), "utf8");
  match(entry, /locator\.chosen/);
  match(entry, /pageWins/);
  match(entry, /<AskStrip \/>/);
  match(entry, /control=\{<LocationControl place=\{place\} urlState=\{pageWins \? urlState : null\} \/>\}/);
  match(entry, /onPlace=\{locator\.connect\}/);
  equal((entry.match(/usePlace\(\)/g) ?? []).length, 1);
  match(entry, /clearAskUrlState/);
  doesNotMatch(entry, /StatePickerMap|ShapeMap|map=/);
  match(source, /requestFocus\("locate"\)/);
  match(source, /\}, \[focusSeq, place, error, locating, focusNow\]\);/);
  match(source, /const connect = useCallback/);
  const chat = readFileSync(new URL("../src/components/chat.tsx", import.meta.url), "utf8");
  match(chat, /priorPlace\.current !== placeKey\) cancel\(\)/);
  match(chat, /clearResolved\(\)/);
});

test("sendTurn forwards district with state and drops a saved district when the prior place differs", async () => {
  const bodies: Array<Record<string, unknown>> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ answer_markdown: "Records are listed.", sources: [], refused: false }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    await sendTurn("Who is my representative?", { state: "OH", district: "03" }, {}, empty, false, new AbortController().signal);
    equal(bodies[0]?.state, "OH");
    equal(bodies[0]?.district, "03");
    equal(requestHasCoords(bodies[0]), false);
    await sendTurn("Who is running for U.S. House in Ohio District 5?", { state: "OH", district: "03" }, {}, empty, false, new AbortController().signal);
    equal(bodies[1]?.state, "OH");
    equal(bodies[1]?.district, "05");
    await sendTurn("Who are the U.S. House candidates in Texas?", { state: "TX" }, { state: "OH", district: "03" }, empty, false, new AbortController().signal);
    equal(bodies[2]?.state, "TX");
    equal(bodies[2]?.district, undefined);
    await sendTurn("Who are Vermont's U.S. Senators?", { state: "VT" }, { state: "OH", district: "03" }, empty, false, new AbortController().signal);
    equal(bodies[3]?.state, "VT");
    equal(bodies[3]?.district, undefined);
    await sendTurn("Who is my representative?", { state: "OH", district: "03" }, { state: "TX", district: "05" }, empty, false, new AbortController().signal);
    equal(bodies[4]?.state, "OH");
    equal(bodies[4]?.district, "03");
    await sendTurn("What are their positions?", { state: "OH", district: "03" }, { state: "OH", district: "03" }, empty, false, new AbortController().signal);
    equal(bodies[5]?.state, "OH");
    equal(bodies[5]?.district, "03");
    await sendTurn("What are their positions?", { state: "OH", district: "03" }, { state: "TX" }, empty, false, new AbortController().signal);
    equal(bodies[6]?.state, "TX");
    equal(bodies[6]?.district, undefined);
    await sendTurn("What are their positions?", { state: "OH", district: "03" }, { state: "VT" }, empty, false, new AbortController().signal);
    equal(bodies[7]?.state, "VT");
    equal(bodies[7]?.district, undefined);
    await sendTurn("What are their positions?", { state: "OH", district: "03" }, { state: "TX", district: "05" }, empty, false, new AbortController().signal);
    equal(bodies[8]?.state, "TX");
    equal(bodies[8]?.district, "05");
    await sendTurn("Who is running for Ohio House District 42?", { state: "OH" }, {}, empty, false, new AbortController().signal);
    equal(bodies[9]?.state, "OH");
    equal(bodies[9]?.district, undefined);
    await sendTurn("Who is running for Ohio House District 42?", { state: "OH", district: "03" }, {}, empty, false, new AbortController().signal);
    equal(bodies[10]?.state, "OH");
    equal(bodies[10]?.district, undefined);
    await sendTurn("Who represents Vermont District 1?", { state: "VT" }, {}, empty, false, new AbortController().signal);
    equal(bodies[11]?.state, "VT");
    equal(bodies[11]?.district, undefined);
    await sendTurn("What are their positions?", { state: "OH", district: "03" }, { state: "OH", district: "42" }, empty, false, new AbortController().signal);
    equal(bodies[12]?.state, "OH");
    equal(bodies[12]?.district, undefined);
    await sendTurn("What are their positions?", {}, { state: "OH", district: "42" }, empty, false, new AbortController().signal);
    equal(bodies[13]?.state, "OH");
    equal(bodies[13]?.district, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const zipSource = readFileSync(new URL("../src/lib/usePlace.ts", import.meta.url), "utf8");
  match(zipSource, /setLocating\(false\)/);
  doesNotMatch(zipSource, /findRacesByZip|applyZip|pendingZip|fallback/);
});

function areaMarkup(error: string | null = null) {
  const place = {
    place: null, approximate: false, locating: false,
    error, status: error ?? "", statusRef: { current: null }, locateRef: { current: null },
    locate() {}, disconnect() {}, connect() {}, refresh() {},
  };
  return renderToStaticMarkup(h(LocationControl, { place: place as never }));
}

test("failed location shows a note and retry with no ZIP form", () => {
  const idle = areaMarkup();
  doesNotMatch(idle, /ZIP code|Find ZIP|Close|Retry|Set your area/);
  equal((idle.match(/<button/g) ?? []).length, 1);
  match(idle, /Use location/);
  const failed = areaMarkup(PLACE_COPY.denied);
  match(failed, /Location is off/);
  match(failed, />Retry</);
  match(failed, /aria-label="Retry location"/);
  match(failed, /ask-place-note/);
  doesNotMatch(failed, /<input|Find ZIP|>Close</);
  doesNotMatch(failed, /state-pick-ask|Choose a state|All states/);
  doesNotMatch(failed, /<select/);
});

test("url state shows the named area and wins over a saved place", () => {
  equal(urlAreaCopy("TX"), "Showing Texas");
  const html = renderToStaticMarkup(h(LocationControl, { urlState: "TX", place: { place: { state: "OH" as const, district: "03" }, approximate: false, locating: false, error: null, status: "Location connected", statusRef: { current: null }, locateRef: { current: null }, locate() {}, disconnect() {}, connect() {}, refresh() {} } as never }));
  match(html, /Showing Texas/);
  match(html, /aria-hidden="true">Texas</);
  match(html, /aria-label="Clear location"/);
  doesNotMatch(html, /Use location/);
  doesNotMatch(html, /Location connected: Ohio/);
});

test("location failure copy asks for a ZIP code", () => {
  for (const reason of ["denied", "timeout", "unsupported", "outside", "unavailable"] as const) {
    match(failCopy(reason), /ZIP/);
    doesNotMatch(failCopy(reason), /pick a state|Enter your ZIP code/);
  }
});

test("a failed locate focuses the retry button", () => {
  const source = readFileSync(new URL("../src/lib/usePlace.ts", import.meta.url), "utf8");
  match(source, /requestFocus\("locate"\)/);
  match(source, /fail\(result\.reason\)/);
});

test("connect writes a chat place without moving focus", () => {
  const source = readFileSync(new URL("../src/lib/usePlace.ts", import.meta.url), "utf8");
  match(source, /writeAskPlace\(found\)/);
  match(source, /setChosen\(true\)/);
  const connect = source.slice(source.indexOf("const connect"), source.indexOf("return { place"));
  doesNotMatch(connect, /requestFocus/);
  const chat = readFileSync(new URL("../src/components/chat.tsx", import.meta.url), "utf8");
  match(chat, /placeFromChat\(message, context\)/);
  const hooks = readFileSync(new URL("../src/lib/chat-hooks.ts", import.meta.url), "utf8");
  match(hooks, /if \(active\.current !== controller\) return; active\.current = null; if \(result\.ok && result\.context\) resolved\.current = result\.context; if \(result\.ok && result\.context\) onResolved/);
});

test("location controls render inside the form above the question input", () => {
  const html = renderToStaticMarkup(h(AskChat, { header: h("div", { className: "ask-strip" }, h("h1", { className: "ask-h" }, "AI Tool")), control: h(LocationIdle), prompts: [], savedPlace: null }));
  match(html, /<h1 class="ask-h">AI Tool<\/h1>/);
  const strip = html.slice(html.indexOf("ask-strip"), html.indexOf("chat-body"));
  doesNotMatch(strip, /ask-place/);
  ok(html.indexOf('aria-label="Ask THE VOTE"') < html.indexOf("Use location"));
  ok(html.indexOf("Use location") < html.indexOf("ask-bar"));
  const form = html.slice(html.indexOf('aria-label="Ask THE VOTE"'));
  match(form, /ask-place/);
  match(form, /Use location/);
});

test("race ask pages keep the race bar and omit the location control", () => {
  const entry = readFileSync(new URL("../src/components/tv/client/AskEntry.tsx", import.meta.url), "utf8");
  match(entry, /header=\{<AskStrip raceLabel=\{race\.label\} \/>\}/);
  match(entry, /Ask about anything/);
  const raceBlock = entry.slice(entry.indexOf("if (race)"), entry.indexOf("return (\n    <AskChat\n      key=\"general\""));
  doesNotMatch(raceBlock, /LocationControl|onPlace|control=/);
});

test("the general drawer gets the location control and state or race drawers do not", () => {
  const dock = readFileSync(new URL("../src/components/tv/client/AskDock.tsx", import.meta.url), "utf8");
  match(dock, /usePlace\(\)/);
  match(dock, /refreshPlace\(\)/);
  match(dock, /control=\{general \? <LocationControl place=\{locator\} \/> : undefined\}/);
  match(dock, /onPlace=\{general \? locator\.connect : undefined\}/);
  match(dock, /savedPlace=\{general \? locator\.place/);
});

test("placeFromChat keeps a matching ZIP and rejects mismatched pairs", () => {
  deepEqual(placeFromChat("43215", { state: "OH", district: "15", zip: "43215" }), { state: "OH", district: "15", zip: "43215" });
  deepEqual(placeFromChat("Who is my representative? 40202", { state: "KY", zip: "40202" }), { state: "KY", district: null, zip: "40202" });
  equal(placeFromChat("43215", { state: "OH", zip: "44101" }), null);
  equal(placeFromChat("Who is my representative in Texas? 43215", { state: "OH", district: "15", zip: "43215" }), null);
  equal(placeFromChat("Who is my representative?", { state: "OH", district: "15", zip: "43215" }), null);
  equal(placeFromChat("43215", { zip: "43215" }), null);
});
