import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { StateMap, senateContests } from "../src/components/tv/NationalRaces";
import { StatePickerMap } from "../src/components/tv/client/StatePickerMap";
import { LocationControl } from "../src/components/tv/client/LocationControl";
import { stateRegions } from "../src/lib/geo";
import { enabledStates } from "../src/lib/model";
import { typeahead } from "../src/lib/hooks";
import { nearestHit, nearestRegion } from "../src/lib/region";
import { stateHref } from "../src/lib/stateDestinations";

Object.assign(globalThis, { React });

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>, params: object = {}, search: object = {}): Promise<string> {
  const { default: Page } = (await load()) as { default: (props: { params: Promise<object>; searchParams: Promise<object> }) => ReactNode | Promise<ReactNode> };
  return html(await Page({ params: Promise.resolve(params), searchParams: Promise.resolve(search) }));
}

function files(root: string): string[] {
  return readdirSync(root, { recursive: true, encoding: "utf8" }).flatMap((file) => /\.(tsx?|jsx?)$/.test(file) ? [join(root, file)] : []);
}

function svgOf(markup: string) {
  return markup.match(/<svg\b[\s\S]*?<\/svg>/)?.[0] ?? "";
}

test("stateHref matches configured slugs and senate race ids", () => {
  for (const state of enabledStates()) {
    equal(stateHref("state", state.code), `/states/${state.slug}`);
    equal(stateHref("races", state.code), `/states/${state.slug}#races`);
  }
  for (const race of senateContests()) equal(stateHref("senate", race.code), `/races/${race.raceId}`);
  equal(stateHref("local", "KY"), "/states/ky?view=local#local");
});

test("Senate view links 35 states and disables New York with the reason", () => {
  const out = renderToStaticMarkup(h(StateMap, { id: "senate-map", label: "Senate", to: ["senate"] }));
  const svg = svgOf(out);
  equal((svg.match(/href="\/races\/2026-senate-[A-Z]{2}"/g) ?? []).length, 35);
  match(svg, /data-region-id="NY"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-region-id="NY"/);
  doesNotMatch(svg, /<a\b[^>]*data-region-id="NY"|data-region-id="NY"[^>]*href=/);
  match(out, /aria-label="New York, No U\.S\. Senate race in 2026"/);
  match(out, /No U\.S\. Senate race in 2026/);
});

test("small states are on the map with no pill buttons", () => {
  const all = renderToStaticMarkup(h(StateMap, { id: "all-map", label: "States", to: ["state"] }));
  const senate = renderToStaticMarkup(h(StateMap, { id: "senate-small", label: "Senate", to: ["senate"] }));
  for (const out of [all, senate]) {
    doesNotMatch(out, /aria-label="Small states"|spm-pills/);
    equal((svgOf(out).match(/<circle\b/g) ?? []).length, 8);
  }
  for (const code of ["CT", "DE", "MA", "MD", "NH", "NJ", "RI", "VT"]) {
    equal(all.split(`href="${stateHref("state", code)}"`).length - 1, 1);
  }
  for (const code of ["DE", "MA", "NH", "NJ", "RI"]) {
    equal(senate.split(`href="${stateHref("senate", code)}"`).length - 1, 1);
  }
  deepEqual(files("src").filter((path) => readFileSync(path, "utf8").includes("SmallStatePills")), []);
});

test("arrow keys reach all 50 states from the tab stop", () => {
  const { regions } = stateRegions();
  const start = (regions.find((row) => row.featured) ?? regions[0]).id;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const id = queue.shift()!;
    for (const direction of [[0, -1], [0, 1], [-1, 0], [1, 0]] as [number, number][]) {
      const next = nearestRegion(regions, id, direction);
      if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  equal(seen.size, 50);
});

test("touch snapping picks the nearest small state within reach", () => {
  const { regions } = stateRegions();
  for (const row of regions.filter((item) => item.hit)) equal(nearestHit(regions, row.x, row.y, 1), row.id);
  const sample = [
    { id: "A", label: "A", d: "", x: 0, y: 0, hit: 12 },
    { id: "B", label: "B", d: "", x: 10, y: 0, hit: 12 },
    { id: "C", label: "C", d: "", x: 20, y: 0 },
  ];
  equal(nearestHit(sample, 4, 0, 22), "A");
  equal(nearestHit(sample, 20, 0, 22), "B");
  equal(nearestHit(sample, 100, 0, 22), null);
  match(readFileSync("src/components/GeoMap.tsx", "utf8"), /onClickCapture=\{snap\} onClick=\{snap\}/);
});

test("select mode renders buttons, the selected chip and All states", () => {
  const out = renderToStaticMarkup(h(StatePickerMap, { mode: "select", id: "ask-map", label: "Choose a state", map: stateRegions(), compact: true, selected: "OH", action: "set your area", onSelect() {} }));
  match(out, /Ohio/);
  match(out, /All states/);
  match(out, /role="button"/);
  doesNotMatch(svgOf(out), /<a\b[^>]*href="\/states\//);
  doesNotMatch(out, /href="\/races\//);
});

test("each map has one tab stop and every state is reachable", () => {
  const out = renderToStaticMarkup(h(StateMap, { id: "keys", label: "States", to: ["state"] }));
  const svg = svgOf(out);
  equal((svg.match(/tabindex="0"/g) ?? []).length, 1);
  const regions = stateRegions().regions;
  equal(regions.length, 50);
  const labels = [...regions].sort((a, b) => a.label.localeCompare(b.label, "en"));
  for (const row of regions) {
    const from = labels.findIndex((item) => item.id === row.id);
    const hit = typeahead(labels.map((item) => item.label), row.label, (from + labels.length - 1) % labels.length);
    equal(labels[hit!]?.id, row.id);
    const east = nearestRegion(regions, row.id, [1, 0]) ?? nearestRegion(regions, row.id, [-1, 0]) ?? nearestRegion(regions, row.id, [0, 1]) ?? nearestRegion(regions, row.id, [0, -1]);
    ok(east);
  }
  match(readFileSync("src/components/GeoMap.tsx", "utf8"), /typeahead\(/);
});

test("races and compare offer both toggles and Ohio links to its Senate race", async () => {
  const races = await page(() => import("../src/app/races/page"));
  const compare = await page(() => import("../src/app/compare/page"));
  for (const out of [races, compare]) {
    match(out, /All races/);
    match(out, /U\.S\. Senate/);
    match(out, /aria-pressed="true"/);
  }
  const ohio = await page(() => import("../src/app/states/[state]/page"), { state: "oh" });
  match(ohio, /href="\/races\/2026-senate-OH"/);
});

test("GeoMap source has no window.open or new-tab links", () => {
  const source = readFileSync("src/components/GeoMap.tsx", "utf8");
  doesNotMatch(source, /window\.open/);
  doesNotMatch(source, /_blank/);
});

test("stateRegions returns the same object", () => {
  equal(stateRegions(), stateRegions());
});

test("pages no longer offer a state dropdown or a 50-state text grid", async () => {
  const names = enabledStates().map((state) => state.name);
  const pages = [
    await page(() => import("../src/app/compare/page")),
    await page(() => import("../src/app/races/page")),
    await page(() => import("../src/app/search/page")),
    await page(() => import("../src/app/page")),
    await page(() => import("../src/app/candidates/page")),
    await page(() => import("../src/app/news/page")),
    await page(() => import("../src/app/local/page")),
    await page(() => import("../src/app/finance/page")),
    await page(() => import("../src/app/officeholders/page")),
    await page(() => import("../src/app/ballot/page")),
    await page(() => import("../src/app/states/page")),
    await page(() => import("../src/app/ask/page")),
    renderToStaticMarkup(h(LocationControl, { place: { place: null, approximate: false, fallback: true, locating: false, pendingZip: false, error: null, status: "", zipRef: { current: null }, statusRef: { current: null }, locateRef: { current: null }, toggleRef: { current: null }, locate() {}, disconnect() {}, toggle() {}, close() {}, applyZip() {}, applyState() {}, openFallback() {} } as never })),
  ];
  for (const out of pages) {
    doesNotMatch(out, /class="state-grid"/);
    for (const block of [...out.matchAll(/<(select|ul|div)\b[^>]*(?:role="listbox")?[^>]*>[\s\S]*?<\/\1>/g)].map((row) => row[0]).filter((block) => /<select\b|role="listbox"/.test(block))) {
      const hits = names.filter((name) => block.includes(name));
      ok(hits.length <= 2, hits.join(", "));
    }
  }
  const ask = pages[pages.length - 2] ?? "";
  doesNotMatch(ask, /state-pick-ask/);
  doesNotMatch(ask, /\bspm\b/);
});

test("source no longer ships the old state chooser components", () => {
  const hits = files("src").flatMap((path) => {
    const text = readFileSync(path, "utf8");
    return ["StatePick", "StateSelect", "StateDirectory", "SenateRaces", "state-grid"].filter((token) => new RegExp(`\\b${token}\\b`).test(text)).map((token) => `${path} ${token}`);
  });
  deepEqual(hits, []);
});
