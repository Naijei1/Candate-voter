import assert, { deepEqual, equal, match } from "node:assert/strict";
import fs, { existsSync } from "node:fs";
import path, { join } from "node:path";
import test from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { currentTab, MOBILE_TABS } from "../src/components/layout/MobileNavigation";
import { HomeHero } from "../src/components/tv/home/HomeHero";
import { HomeMoney } from "../src/components/tv/home/HomeMoney";
import { stateRows } from "../src/components/tv/StateExplorer";
import { UsGeoMap, type GeoState } from "../src/components/tv/UsGeoMap";
import { US_POSTALS, US_STATE_SHAPES } from "../src/lib/geo/index";
import { stateConfig } from "../src/lib/states";
import { HOME_NAV, MOBILE_TAB_IDS, MORE, PRIMARY, sectionOf, SECTIONS } from "../src/lib/tv/nav";
import { answerQuestion, siteIndex } from "../src/lib/tv/view";

test("phone navigation goes directly to Home and four existing section pages", () => {
  deepEqual(MOBILE_TABS.map(({ href }) => href), ["/", "/states", "/ask", "/news", "/finance"]);
  for (const tab of MOBILE_TABS) { const page = tab.href.startsWith("/states/") ? "src/app/states/[state]/page.tsx" : join("src/app", tab.href, "page.tsx"); assert.ok(existsSync(page), tab.href); assert.doesNotMatch(tab.label, /about|national|congress|local|watchlist/i); equal(currentTab(tab.href, tab), "page"); }
});
test("detail pages keep the relevant tab marked without marking Home", () => {
  for (const [path, expected] of [ ["/ballot", "map"], ["/states/ky/counties/fayette", "map"], ["/ask?q=x", undefined], ["/news/feed", "news"], ["/finance/committees/C1", "money"], ["/races/2026-senate-KY", undefined] ] as const) {
    deepEqual(MOBILE_TABS.filter((tab) => currentTab(path, tab)).map(({ id }) => id), expected ? [expected] : [], path);
  }
  equal(currentTab("/finance-example", MOBILE_TABS[4]), undefined);
});
test("tab names match the page titles they open", () => { deepEqual(MOBILE_TABS.map(({ label }) => label), ["Home", "Map", "AI Tool", "News", "Finances"]); });
test("the hero offers playback before loading video and links official results", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 18) }); const html = renderToStaticMarkup(createElement(HomeHero)); match(html, /<button[^>]*>[^]*?Play film<\/button>/); assert.doesNotMatch(html, /<video\b/); match(html, /See official results/);
});
test("the ticker exposes a pause button and only one accessible list", () => {
  const html = renderToStaticMarkup(createElement(HomeMoney)); match(html, /Pause money ticker/); const region = html.split('aria-label="Campaign money by candidate"')[1]; assert.ok(region); const lists = [...region.matchAll(/<ul([^>]*)>([\s\S]*?)<\/ul>/g)].slice(0, 2); equal(lists.length, 2);
  assert.doesNotMatch(lists[0][1], /\s(?:inert|aria-hidden)=/); match(lists[1][1], /inert/); match(lists[1][1], /aria-hidden="true"/); equal(lists[0][2], lists[1][2]);
});

(globalThis as { React?: typeof React }).React = React;
test("every PRIMARY and MORE nav link resolves to a page and sectionOf handles nested /measures", () => {
  equal(PRIMARY.length, 5); for (const item of [...PRIMARY, ...MORE]) { const slug = item.href.replace(/^\//, ""); const pagePath = path.join(process.cwd(), "src", "app", slug, "page.tsx"); assert.ok(fs.existsSync(pagePath), "Missing page for " + item.href); }
  equal(sectionOf("/measures"), "measures"); equal(sectionOf("/measures/ky-amendment-1"), "measures");
});

test("state alias redirects keep the query string", async () => {
  const { NextRequest } = await import("next/server"); const { middleware } = await import("../src/middleware"); const ky = await middleware(new NextRequest("https://voter.naijei.com/states/KY?view=congressional")); equal(ky.status, 308); equal(ky.headers.get("location"), "https://voter.naijei.com/states/ky?view=congressional");
  const ny = await middleware(new NextRequest("https://voter.naijei.com/states/New%20York")); equal(ny.headers.get("location"), "https://voter.naijei.com/states/ny"); const canonical = await middleware(new NextRequest("https://voter.naijei.com/states/ky?view=congressional")); equal(canonical.headers.get("location"), null);
  const unknown = await middleware(new NextRequest("https://voter.naijei.com/states/zz")); equal(unknown.headers.get("location"), null);
});
function render(states: GeoState[], zoomable: boolean): string { return renderToStaticMarkup(React.createElement(UsGeoMap, { states, zoomable, idBase: "t", label: "United States map." })); }
test("the U.S. map draws every state's real outline, not a tile grid", () => {
  const rows = stateRows(); equal(rows.length, 50); const states = new Set([...US_POSTALS].filter((code) => code !== "DC")); deepEqual(new Set(rows.map((row) => row.code)), states); const html = render(rows, true); equal(html.match(/<path class="geo-p" d="M/g)?.length, 50);
  for (const shape of US_STATE_SHAPES) { if (states.has(shape.postal)) assert.ok(html.includes(`d="${shape.d}"`), shape.postal); }
  match(html, /viewBox="0 0 960 600"/);
});
test("one state holds the tab stop and every state has a plain accessible name", () => {
  const rows = stateRows(); const html = render(rows, true); equal(html.match(/tabindex="0"/g)?.length, 1); match(html, /id="t-KY"[^>]*tabindex="0"/); match(html, /data-zoom=""[^>]*role="button"[^>]*aria-label="Kentucky: full ballot guide. Zoom in"/); equal(html.match(/data-zoom=""/g)?.length, 50);
  match(html, /href="\/states\/oh"[^>]*aria-label="Ohio: U.S. House districts. Zoom in"/); match(html, /href="\/states\/wy"[^>]*aria-label="Wyoming: U.S. House districts. Zoom in"/); equal(html.match(/<a [^>]*href="\/states\/[a-z]{2}"/g)?.length, 50); match(html, /<g class="geo-ls" aria-hidden="true">/);
  assert.doesNotMatch(render(rows, false), /data-zoom|role="button"/);
});
test("state aliases redirect permanently and unknown states stay missing", async () => {
  const { default: page } = await import("../src/app/states/[state]/page"); for (const state of ["KY", "kentucky", "Kentucky"]) { await assert.rejects(page({ params: Promise.resolve({ state }) }), { digest: "NEXT_REDIRECT;replace;/states/ky;308;" }); }
  await assert.rejects(page({ params: Promise.resolve({ state: "ZZ" }) }), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});


test("header, phone menu and tab bar share one list of section names", () => {
  deepEqual( SECTIONS.map((item) => item.label), ["Election Map", "AI Tool", "News", "Finances", "Races to Watch", "Compare", "Affects Me", "Podcast & Videos", "Ballot Measures"] ); deepEqual(MOBILE_TABS.map((tab) => tab.href), [HOME_NAV.href, ...MOBILE_TAB_IDS.map((id) => SECTIONS.find((item) => item.id === id)?.href)]);
  deepEqual(PRIMARY.map(item => item.id), ["map", "ask", "news", "money", "compare"]); deepEqual(MORE.map(item => item.href), ["/races", "/affects-me", "/videos", "/measures"]); for (const item of MORE) equal(sectionOf(item.href), item.id); equal(siteIndex().some((entry) => /^\/(polls|measures)$/.test(entry.h)), false);
});
test("Where to vote links only to the state's official voter lookup", () => { const state = stateConfig(); equal(state.voterInfo.href, "https://vrsws.sos.ky.gov/VIC/Default.aspx"); const answer = answerQuestion("Where do I vote?"); deepEqual(answer.sources, [{ label: state.voterInfo.label, url: state.voterInfo.href }]); });
