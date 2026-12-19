import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { currentTab, keyboardOpen, MOBILE_TABS, raisesKeyboard } from "../src/components/layout/MobileNavigation";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeHero } from "../src/components/tv/home/HomeHero";
import { HomeMoney } from "../src/components/tv/home/HomeMoney";
import { MatchView, zipInputCode, zipMatch } from "../src/components/tv/client/home/Locate";
import { getZipLookup } from "../src/lib/api/handlers";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { MORE, PRIMARY, sectionOf, HOME_NAV, MOBILE_TAB_IDS, SECTIONS } from "../src/lib/tv/nav";
import { restoresStoredPlace } from "../src/lib/place/selection";
import { shouldPlayFilm } from "../src/lib/site/film";
import { Button } from "../src/components/ui/Button";
import { UsGeoMap, type GeoState } from "../src/components/tv/UsGeoMap";
import { stateRows } from "../src/components/tv/StateExplorer";
import { FederalMap } from "../src/components/tv/client/home/FederalMap";
import { US_POSTALS, US_STATE_SHAPES } from "../src/lib/geo/us-states";
import { makeRace } from "./fixtures/factories";
import { DC_CALLOUT } from "../src/lib/geo/dc-label";
import { filingCoverageLabel, presidentialRace, senateCandidateCount, spotlightRaces, stateRaces, statesWithRaces } from "../src/lib/landing";
import { type Race } from "../src/lib/types";
import { shortMoney } from "../src/lib/finance/model";
import { longDayLabel } from "../src/lib/format";
import { stateConfig } from "../src/lib/states";
import { answerQuestion } from "../src/lib/tv/ask";
import { electionStatus } from "../src/lib/tv/election";
import { partyInfo } from "../src/lib/tv/party";
import { siteIndex } from "../src/lib/tv/site-index";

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
test("the tab bar hides while the on-screen keyboard is open", () => {
  equal(keyboardOpen({ focusedField: true, layoutHeight: 844, visualHeight: 844 }), true); equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: 500 }), true); equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: 800 }), false);
  equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: null }), false); const field = (tag: string, type?: string) => Object.assign(new EventTarget(), { matches: (selector: string) => selector.split(",").some((part) => part.trim().split("[")[0] === tag), getAttribute: () => type ?? null });
  equal(raisesKeyboard(field("input")), true); equal(raisesKeyboard(field("input", "tel")), true); equal(raisesKeyboard(field("input", "checkbox")), false); equal(raisesKeyboard(field("textarea")), true); equal(raisesKeyboard(field("button")), false); equal(raisesKeyboard(null), false);
});

Object.assign(globalThis, { React });
test("the hero offers playback before loading video and links official results", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 18) }); const html = renderToStaticMarkup(createElement(HomeHero)); match(html, /<button[^>]*>[^]*?Play film<\/button>/); assert.doesNotMatch(html, /<video\b/); match(html, /See official results/);
});
test("the ticker exposes a pause button and only one accessible list", () => {
  const html = renderToStaticMarkup(createElement(HomeMoney)); match(html, /Pause money ticker/); const region = html.split('aria-label="Campaign money by candidate"')[1]; assert.ok(region); const lists = [...region.matchAll(/<ul([^>]*)>([\s\S]*?)<\/ul>/g)].slice(0, 2); equal(lists.length, 2);
  assert.doesNotMatch(lists[0][1], /\s(?:inert|aria-hidden)=/); match(lists[1][1], /inert/); match(lists[1][1], /aria-hidden="true"/); equal(lists[0][2], lists[1][2]);
});

(globalThis as { React?: typeof React }).React = React;
test("non-KY ZIP lookup renders returned federal House and Senate race links alongside state page link", () => {
  const match = zipMatch( { version: 1, zip: "43215", year: 2026, state: "OH", districts: [{ district: "03", raceId: "2026-house-OH-03" }], senateRaceId: "2026-senate-OH", raceIds: ["2026-senate-OH", "2026-house-OH-03"], races: [ { raceId: "2026-senate-OH", office: "senate", cycle: 2026, state: "OH", district: null, title: "U.S. Senate, Ohio", jurisdiction: "Ohio", sourceUrl: "https://www.fec.gov/data/elections/", updatedAt: "2026-10-26T05:00:00.000Z" }, { raceId: "2026-house-OH-03", office: "house", cycle: 2026, state: "OH", district: "03", title: "U.S. House, Ohio District 3", jurisdiction: "Ohio District 3", sourceUrl: "https://www.fec.gov/data/elections/", updatedAt: "2026-10-26T05:00:00.000Z" }, ], }, {}, );
  assert.ok(match && "outside" in match); equal(match.races.length, 2); const html = renderToStaticMarkup(React.createElement(MatchView, { match, races: {} })); assert.ok(html.includes('href="/races/2026-senate-OH"')); assert.ok(html.includes('href="/races/2026-house-OH-03"')); assert.ok(html.includes('href="/states/oh"'));
  assert.ok(html.includes("State and county ballots are coming next"));
});
test("zipInputCode accepts 5-digit, whitespace-padded, and ZIP+4 inputs and rejects short codes", () => { equal(zipInputCode("40507"), "40507"); equal(zipInputCode(" 40502-1234 "), "40502"); equal(zipInputCode("4321"), null); equal(zipInputCode("abcde"), null); });
test("getZipLookup returns 503 when repository fails", async () => {
  const repo = new MemoryVoterRepository(); repo.listRacesByCycle = async () => { throw new Error("storage offline"); };
  const response = await getZipLookup( new Request("https://voter.example/api/v1/lookup/zip?zip=43215&year=2026", { headers: { authorization: "Bearer test-key" } }), { env: { CANDATE_API_KEY: "test-key" }, repository: () => repo, lookupZip: async () => ({ state: "OH", districts: ["03"] }) } ); equal(response.status, 503);
});
test("every PRIMARY and MORE nav link resolves to a page and sectionOf handles nested /measures", () => {
  equal(PRIMARY.length, 5); for (const item of [...PRIMARY, ...MORE]) { const slug = item.href.replace(/^\//, ""); const pagePath = path.join(process.cwd(), "src", "app", slug, "page.tsx"); assert.ok(fs.existsSync(pagePath), "Missing page for " + item.href); }
  equal(sectionOf("/measures"), "measures"); equal(sectionOf("/measures/ky-amendment-1"), "measures");
});

test("a saved place is not written back onto the landing page", () => { equal(restoresStoredPlace("/"), false); equal(restoresStoredPlace("/ballot"), true); equal(restoresStoredPlace("/races/2026-house-KY-03"), true); });
test("the film stays paused off screen when the tab returns", () => { equal(shouldPlayFilm({ tabHidden: false, heroOnScreen: true }), true); equal(shouldPlayFilm({ tabHidden: false, heroOnScreen: false }), false); equal(shouldPlayFilm({ tabHidden: true, heroOnScreen: true }), false); });

test("the highlight layer is its own group inside the zoomed map group, before the labels", () => {
  const html = renderToStaticMarkup(React.createElement(UsGeoMap, { states: stateRows(), zoomable: true, idBase: "t", label: "Map." })); const overlay = html.indexOf('<g class="geo-ovl"'); const labels = html.indexOf('<g class="geo-ls"'); assert.ok(overlay > 0 && labels > overlay);
  match(html, /<g class="geo-ovl" aria-hidden="true"><\/g>/);
});
test("a state district map reserves its stage while the districts load", () => {
  const html = renderToStaticMarkup(React.createElement(FederalMap, { state: { code: "OH", name: "Ohio", href: "/states/oh", covered: false }, back: () => {} })); match(html, /class="min-w-0"><div class="[^"]*w-full \[aspect-ratio:4_\/_3\]" aria-hidden="true"/); match(html, /Loading districts/);
});
test("state alias redirects keep the query string", async () => {
  const { NextRequest } = await import("next/server"); const { middleware } = await import("../src/middleware"); const ky = await middleware(new NextRequest("https://voter.naijei.com/states/KY?view=congressional")); equal(ky.status, 308); equal(ky.headers.get("location"), "https://voter.naijei.com/states/ky?view=congressional");
  const ny = await middleware(new NextRequest("https://voter.naijei.com/states/New%20York")); equal(ny.headers.get("location"), "https://voter.naijei.com/states/ny"); const canonical = await middleware(new NextRequest("https://voter.naijei.com/states/ky?view=congressional")); equal(canonical.headers.get("location"), null);
  const unknown = await middleware(new NextRequest("https://voter.naijei.com/states/zz")); equal(unknown.headers.get("location"), null);
});
test("FederalMap offers a working retry after a failed load", (t) => {
  const updates: unknown[] = []; const values = [null, "", 0]; t.mock.method(React, "useRef", () => ({ current: null })); t.mock.method(React, "useEffect", () => {}); t.mock.method(React, "useState", () => [values.shift(), (value: unknown) => { updates.push(typeof value === "function" ? value(0) : value); }]);
  const tree = FederalMap({ state: { code: "OH", name: "Ohio", href: "/states/oh", covered: false }, back: () => {} });
  function clickRetry(node: React.ReactNode): boolean {
    return React.Children.toArray(node).some((child) => { if (!React.isValidElement<{ children?: React.ReactNode; onClick?: () => void }>(child)) return false; if (child.type === Button && child.props.children === "Try again") { child.props.onClick?.(); return true; } return clickRetry(child.props.children); });
  }
  assert.ok(clickRetry(tree)); deepEqual(updates, [undefined, 1]);
});

describe("Election map", () => {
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
  test("the district action rejects unknown states and returns ordered Census shapes without database access during builds", async (t) => {
    const { districtMapFor } = await import("../src/lib/tv/district-map"); const previous = process.env.NEXT_PHASE; t.after(() => { if (previous === undefined) delete process.env.NEXT_PHASE; else process.env.NEXT_PHASE = previous; }); process.env.NEXT_PHASE = "phase-production-build"; equal(await districtMapFor("DC"), null);
    for (const row of stateRows()) {
      const map = await districtMapFor(row.code); assert.ok(map); assert.ok(map.districts.length); if (map.districts.length <= 8) assert.ok(map.districts.every((item) => item.labeled)); if (row.code === "TX") { assert.ok(map.districts.some((item) => item.labeled)); assert.ok(map.districts.some((item) => !item.labeled)); }
      for (const [index, item] of map.districts.entries()) { equal(item.district, map.districts.length === 1 ? "00" : String(index + 1).padStart(2, "0")); match(item.d, /^M/); deepEqual(item.candidates, []); }
    }
  });
});

describe("State discovery", () => {
  const older = "2026-05-01T00:00:00.000Z"; const newer = "2026-10-01T00:00:00.000Z"; function race(partial: Pick<Race, "raceId" | "office" | "title"> & Partial<Race>): Race { return makeRace({ cycle: 2026, sourceUrl: "https://www.fec.gov/data/candidates/", updatedAt: older, ...partial }); }
  test("spotlight picks one race per office by newest update, not by party or size", () => {
    const races = [ race({ raceId: "2026-senate-WY", office: "senate", title: "U.S. Senate, Wyoming", state: "WY", updatedAt: newer }), race({ raceId: "2026-senate-CA", office: "senate", title: "U.S. Senate, California", state: "CA", updatedAt: older }), race({ raceId: "2026-house-CA-12", office: "house", title: "U.S. House, California District 12", state: "CA", district: "12", updatedAt: older }), race({ raceId: "2026-house-TX-07", office: "house", title: "U.S. House, Texas District 7", state: "TX", district: "07", updatedAt: newer }), race({ raceId: "2028-president", office: "president", title: "President", cycle: 2028 }), ];
    deepEqual(spotlightRaces(races).map((item) => item.raceId), ["2028-president", "2026-senate-WY", "2026-house-TX-07"]);
  });
  test("spotlight fills open spots from the newest remaining race", () => {
    const races = [ race({ raceId: "2026-senate-ME", office: "senate", title: "Senate ME", state: "ME", updatedAt: older }), race({ raceId: "2026-senate-OR", office: "senate", title: "Senate OR", state: "OR", updatedAt: newer }) ]; deepEqual(spotlightRaces(races).map((item) => item.raceId), ["2026-senate-OR", "2026-senate-ME"]);
  });
  test("state view lists Senate and House only, with president kept national", () => {
    const races = [ race({ raceId: "2026-president", office: "president", title: "President" }), race({ raceId: "2026-senate-VA", office: "senate", title: "U.S. Senate, Virginia", state: "VA", jurisdiction: "Virginia" }), race({ raceId: "2026-house-VA-02", office: "house", title: "House 2", state: "VA", district: "02" }), race({ raceId: "2026-house-VA-01", office: "house", title: "House 1", state: "VA", district: "01" }), race({ raceId: "2026-senate-MD", office: "senate", title: "U.S. Senate, Maryland", state: "MD" }), ];
    deepEqual(stateRaces(races, "VA").map((item) => item.raceId), ["2026-senate-VA", "2026-house-VA-01", "2026-house-VA-02"]); equal(presidentialRace(races)?.raceId, "2026-president"); equal(stateRaces(races, "WY").length, 0);
    equal( filingCoverageLabel(races, "WY"), "0 of 1 districts have a filing. Counts are FEC Form 2 electronic filings stored so far, not a full ballot or a certified candidate list." );
    equal( filingCoverageLabel(races, "VA"), "Someone has filed for Senate. 2 of 11 districts have a filing. Counts are FEC Form 2 electronic filings stored so far, not a full ballot or a certified candidate list." ); match(filingCoverageLabel(races, "VA"), /2 of 11 districts have a filing/);
    deepEqual(statesWithRaces(races), ["MD", "VA"]); const onlyStub = race({ raceId: "2026-house-WY-00", office: "house", title: "U.S. House, Wyoming at-large", state: "WY", district: "00", updatedAt: null, empty: true }); deepEqual(spotlightRaces([onlyStub, races[3]!]).map((item) => item.raceId), ["2026-house-VA-01"]);
    deepEqual(statesWithRaces([onlyStub, ...races]), ["MD", "VA"]);
  });
  test("the state map is one geographic outline per state and DC", () => {
    equal(US_STATE_SHAPES.length, 51); const codes = US_STATE_SHAPES.map((shape) => shape.postal); equal(new Set(codes).size, 51); for (const postal of ["CA", "TX", "NY", "AK", "HI", "DC", "VA"]) { assert.ok(codes.includes(postal)); }
    for (const shape of US_STATE_SHAPES) { match(shape.d, /^M[\d.-]/); assert.ok(shape.d.length > 40); }
    const dc = US_STATE_SHAPES.find((shape) => shape.postal === "DC"); assert.ok(dc); const nums = dc.d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []; let maxX = -Infinity; let maxY = -Infinity; for (let index = 0; index < nums.length; index += 2) { maxX = Math.max(maxX, nums[index] ?? 0); maxY = Math.max(maxY, nums[index + 1] ?? 0); }
    assert.ok(DC_CALLOUT.labelX > maxX); assert.ok(DC_CALLOUT.labelY > maxY);
  });
  test("coverage and the map ignore empty ballot stubs", () => {
    const races = [ race({ raceId: "2026-house-KY-04", office: "house", title: "House 4", state: "KY", district: "04" }), race({ raceId: "2026-house-KY-01", office: "house", title: "U.S. House, Kentucky District 1", state: "KY", district: "01", empty: true, updatedAt: null }), race({ raceId: "2026-senate-KY", office: "senate", title: "U.S. Senate, Kentucky", state: "KY", empty: true, updatedAt: null }), race({ raceId: "2026-house-WY-00", office: "house", title: "U.S. House, Wyoming at-large", state: "WY", district: "00", empty: true, updatedAt: null }), ];
    match(filingCoverageLabel(races, "KY", 2026), /1 of 6 districts has a filing/); assert.doesNotMatch(filingCoverageLabel(races, "KY", 2026), /Someone has filed for Senate/); deepEqual(statesWithRaces(races), ["KY"]); deepEqual(spotlightRaces(races).map((item) => item.raceId), ["2026-house-KY-04"]);
    equal(stateRaces(races, "KY").length, 3);
  });
  test("KY panel loads Senate and House race ids for that state", () => {
    const races = [ race({ raceId: "2026-president", office: "president", title: "President" }), race({ raceId: "2026-senate-KY", office: "senate", title: "U.S. Senate, Kentucky", state: "KY" }), race({ raceId: "2026-house-KY-06", office: "house", title: "House 6", state: "KY", district: "06" }), race({ raceId: "2026-house-KY-04", office: "house", title: "House 4", state: "KY", district: "04" }), race({ raceId: "2026-house-KY-05", office: "house", title: "House 5", state: "KY", district: "05" }), race({ raceId: "2026-senate-TN", office: "senate", title: "U.S. Senate, Tennessee", state: "TN" }), ];
    deepEqual(stateRaces(races, "KY").map((item) => item.raceId), [ "2026-senate-KY", "2026-house-KY-04", "2026-house-KY-05", "2026-house-KY-06" ]);
  });
  test("senate footer count is people on the race, not the race row", () => {
    const races = [ race({ raceId: "2026-senate-KY", office: "senate", title: "U.S. Senate, Kentucky", state: "KY", jurisdiction: "Kentucky" }), race({ raceId: "2026-house-KY-03", office: "house", title: "U.S. House, Kentucky District 3", state: "KY", district: "03" }) ];
    equal(senateCandidateCount(races, (id) => (id === "2026-senate-KY" ? 2 : undefined)), 2); equal(senateCandidateCount(races, () => undefined), null); equal(senateCandidateCount(races, () => null), null);
    equal(senateCandidateCount(races.map((item) => (item.office === "senate" ? { ...item, empty: true } : item)), () => undefined), 0); equal(senateCandidateCount([], () => 4), 0);
  });
});

test("header, phone menu and tab bar share one list of section names", () => {
  deepEqual( SECTIONS.map((item) => item.label), ["Election Map", "AI Tool", "News", "Finances", "Races to Watch", "Compare", "Affects Me", "Podcast & Videos", "Ballot Measures"] ); deepEqual(MOBILE_TABS.map((tab) => tab.href), [HOME_NAV.href, ...MOBILE_TAB_IDS.map((id) => SECTIONS.find((item) => item.id === id)?.href)]);
  deepEqual(PRIMARY.map(item => item.id), ["map", "ask", "news", "money", "compare"]); deepEqual(MORE.map(item => item.href), ["/races", "/affects-me", "/videos", "/measures"]); for (const item of MORE) equal(sectionOf(item.href), item.id); equal(siteIndex().some((entry) => /^\/(polls|measures)$/.test(entry.h)), false);
});
test("Where to vote links only to the state's official voter lookup", () => { const state = stateConfig(); equal(state.voterInfo.href, "https://vrsws.sos.ky.gov/VIC/Default.aspx"); const answer = answerQuestion("Where do I vote?"); deepEqual(answer.sources, [{ label: state.voterInfo.label, url: state.voterInfo.href }]); });
test("the election status line uses plain dates", () => {
  const state = stateConfig(); equal(longDayLabel("2026-11-03"), "Tuesday, November 3, 2026"); const after = electionStatus(state, new Date("2026-11-28T12:00:00Z")); equal(after.over, true); equal(after.text, "Kentucky’s general election was Tuesday, November 3, 2026. It is over.");
  equal(electionStatus(state, new Date("2026-10-01T12:00:00Z")).over, false);
});
test("plain words: party names and money amounts", () => { equal(partyInfo("Republican").tag, "Republican"); equal(partyInfo("Democratic").tag, "Democratic"); equal(shortMoney(12_476_747.89), "$12.5 million"); equal(shortMoney(2_000_000), "$2 million"); equal(shortMoney(48_210), "$48,000"); });
