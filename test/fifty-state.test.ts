import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { Writable } from "node:stream";
import { dynamicParams, generateStaticParams } from "../src/app/states/[state]/page";
import { FilingsFallback } from "../src/components/tv/FilingsFallback";
import { WhereToVote } from "../src/components/tv/WhereToVote";
import { isCdFeatureCollection, outlineMap } from "../src/lib/geo";
import { expectedRaceById, fullGuideStates, houseDistrictCodes, STATE_CODES, stateConfig, type FederalStateConfig } from "../src/lib/model";
import { nationalContestCount, nationalQuestions, nationalTelemetry } from "../src/lib/national";
import { expectedContests, fecStateSearchUrl } from "../src/lib/stateContests";
import { Coverage } from "../src/components/tv/client/affects/Coverage";
import { LocationForm } from "../src/components/tv/client/affects/LocationForm";
import { linkAffectsPlace } from "../src/lib/affects/links";
import type { AffectsPlace } from "../src/lib/affects/types";
import { executeChatTool, postChat, type ChatDeps } from "../src/lib/chat";
import { incomingSeats, loadGovernments, websiteHref } from "../src/lib/officials";
import { createRateLimiter, MemoryVoterRepository } from "../src/lib/store";
import { federalRecordsFor, sourceDirectory } from "../src/lib/view";

Object.assign(globalThis, { React });

function federal(code: "OH" | "IN" | "VT"): FederalStateConfig {
  const state = stateConfig(code);
  if (state.guide !== "federal") throw new Error(code);
  return state;
}

test("generateStaticParams returns only full-guide states and keeps dynamicParams", () => {
  deepEqual(generateStaticParams(), fullGuideStates().map((state) => ({ state: state.slug })));
  deepEqual(generateStaticParams().map((row) => row.state), ["ky"]);
  equal(dynamicParams, true);
});

test("the build guard still returns missing without a repository", async () => {
  const previous = process.env.NEXT_PHASE;
  process.env.NEXT_PHASE = "phase-production-build";
  try {
    deepEqual(await federalRecordsFor(stateConfig("OH")), { status: "missing" });
  } finally {
    if (previous === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = previous;
  }
});

test("an injected repository returns Ohio filers with status ok", async () => {
  const repo = new MemoryVoterRepository();
  await repo.upsertRace({ raceId: "2026-senate-OH", office: "senate", cycle: 2026, state: "OH", district: null, title: "U.S. Senate, Ohio", jurisdiction: "Ohio", sourceUrl: "https://www.fec.gov/data/candidates/?election_year=2026&office=S&state=OH", updatedAt: "2026-10-26T00:00:00.000Z" });
  await repo.upsertCandidate({ candidateId: "S6OH00123", raceId: "2026-senate-OH", displayName: "Jane Marie Filer", nameAsFiled: "FILER, JANE MARIE", office: "senate", partyAffiliation: "DEM", fecCandidateId: "S6OH00123", sourceUrl: "https://www.fec.gov/data/candidate/S6OH00123/", sourceLoadedAt: "2026-10-26 04:00:00", updatedAt: "2026-10-26T05:00:00.000Z" });
  const records = await federalRecordsFor(stateConfig("OH"), { repository: repo });
  equal(records.status, "ok");
  if (records.status !== "ok") return;
  const senate = records.races.find((race) => race.raceId === "2026-senate-OH");
  ok(senate);
  equal(senate?.candidates.some((person) => person.name === "Jane Marie Filer"), true);
});

test("expectedContests includes every House seat for OH, TX, NY and at-large VT", () => {
  for (const code of ["OH", "TX", "NY", "VT"] as const) {
    const state = stateConfig(code);
    const contests = expectedContests(state);
    const house = contests.filter((race) => race.office === "house").map((race) => race.district);
    deepEqual(house, houseDistrictCodes(state));
    equal(contests.some((race) => race.raceId === `2026-senate-${code}`), expectedRaceById(`2026-senate-${code}`) != null);
  }
  deepEqual(expectedContests(stateConfig("VT")).map((race) => race.raceId), ["2026-house-VT-00"]);
  equal(expectedContests(stateConfig("IN")).some((race) => race.raceId === "2026-senate-IN"), false);
  ok(expectedContests(stateConfig("OH")).some((race) => race.raceId === "2026-senate-OH"));
});

test("the fallback contains race and FEC links and never says there are no candidates", () => {
  for (const code of ["OH", "IN", "VT"] as const) {
    const state = federal(code);
    const out = renderToStaticMarkup(h(FilingsFallback, { state }));
    match(out, /couldn’t load/);
    match(out, /fec\.gov\/data\/candidates/);
    match(out, new RegExp(`election_year=${state.cycle}`));
    match(out, new RegExp(`state=${state.code}`));
    match(out, new RegExp(fecStateSearchUrl(state).replace(/&/g, "&amp;").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    for (const race of expectedContests(state)) match(out, new RegExp(`href="/races/${race.raceId}"`));
    doesNotMatch(out, /no candidates/i);
    doesNotMatch(out, /there are no candidates/i);
    if (code !== "OH") doesNotMatch(out, new RegExp(`/races/2026-senate-${code}`));
  }
});

test("all 50 cd120 files match their expected district codes", () => {
  equal(STATE_CODES.length, 50);
  for (const code of STATE_CODES) {
    const raw = JSON.parse(readFileSync(`public/geo/cd120/${code}.json`, "utf8"));
    ok(isCdFeatureCollection(raw), code);
    const codes = [...new Set(raw.features.flatMap((feature) => {
      const district = typeof feature.properties?.district === "string" ? feature.properties.district.trim().padStart(2, "0") : "";
      return /^\d{2}$/.test(district) ? [district] : [];
    }))].sort();
    deepEqual(codes, houseDistrictCodes(code), code);
    deepEqual(outlineMap(code).districts.map((row) => row.district), houseDistrictCodes(code), code);
  }
});

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>): Promise<string> {
  const { default: Page } = (await load()) as { default: (props: { params: Promise<object>; searchParams: Promise<object> }) => ReactNode | Promise<ReactNode> };
  return html(await Page({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
}

const source = (file: string) => readFileSync("src/" + file, "utf8");

test("Kentucky and Ohio show their own office label and host as text", () => {
  const kentucky = renderToStaticMarkup(h(WhereToVote, { state: stateConfig("KY") }));
  match(kentucky, /Kentucky Voter Information Center/);
  match(kentucky, /vrsws\.sos\.ky\.gov/);
  doesNotMatch(kentucky, /<a\b/);
  const ohio = stateConfig("OH");
  const ohioMarkup = renderToStaticMarkup(h(WhereToVote, { state: ohio }));
  match(ohioMarkup, new RegExp(ohio.voterInfo.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  match(ohioMarkup, /sos\.state\.oh\.us/);
  doesNotMatch(ohioMarkup, /<a\b/);
  doesNotMatch(ohioMarkup, /vrsws\.sos\.ky\.gov/);
  doesNotMatch(ohioMarkup, /Kentucky Voter Information Center/);
});

test("the footer links to Find my races and does not send voters to Kentucky", () => {
  const footer = source("components/layout.tsx");
  match(footer, /href="\/ballot"/);
  match(footer, /Find my races/);
  doesNotMatch(footer, /<WhereToVote/);
  doesNotMatch(footer, /vrsws\.sos\.ky\.gov/);
  doesNotMatch(source("components/browser.tsx"), /Where to vote/);
  doesNotMatch(source("components/tv/home/HomeView.tsx"), /WhereToVote|Where to vote/);
});

test("layout, WhereToVote and jumps contain no zero-argument stateConfig", () => {
  for (const file of ["components/layout.tsx", "components/tv/WhereToVote.tsx", "lib/search/jumps.ts"]) {
    doesNotMatch(source(file), /stateConfig\(\)/);
  }
  match(source("components/browser.tsx"), /Races in all 50 states/);
  match(source("lib/search/jumps.ts"), /Races in all 50 states/);
  match(source("lib/search/jumps.ts"), /h: "\/states"/);
  doesNotMatch(source("components/layout.tsx"), /All Kentucky races/);
  doesNotMatch(source("components/browser.tsx"), /All Kentucky races/);
});

test("national telemetry contains no unlabeled Kentucky count", () => {
  const metrics = nationalTelemetry();
  equal(metrics.find((row) => row.label === "States")?.value, "50");
  equal(metrics.find((row) => row.label === "Seats in Congress")?.value, incomingSeats().length.toLocaleString("en-US"));
  equal(metrics.find((row) => row.label === "Federal races in 2026")?.value, nationalContestCount().toLocaleString("en-US"));
  ok(metrics.find((row) => row.label === "Local governments")?.value);
  for (const row of metrics) {
    doesNotMatch(row.label, /Kentucky/);
    ok(row.value.trim() && !/NaN|undefined|^0$/.test(row.value));
  }
  equal(metrics.filter((row) => /Kentucky/.test(row.label)).length, 0);
});

test("national questions come from real state prompts", () => {
  deepEqual(nationalQuestions(), [
    "Who are Ohio's U.S. Senators?",
    "Who has filed to run for the U.S. House in Texas?",
    "What local offices do voters elect in New York?",
    "Where can I find California's official election website?",
  ]);
});

test("the homepage map starts with no selected state and keeps the Kentucky guide panel", () => {
  const map = source("components/tv/client/home/ElectionMap.tsx");
  match(map, /useZoom\("home-map",states,usMap\)/);
  doesNotMatch(map, /useZoom\("home-map",states,usMap,data\.state\.code\)/);
  match(map, /GuidePanel/);
  match(map, /local=\{local\}/);
  match(source("components/tv/home/HomeView.tsx"), /nationalTelemetry\(\)/);
  match(source("components/tv/home/HomeView.tsx"), /See who represents you and who filed to run for Congress in all 50 states/);
  match(source("components/tv/home/HomeView.tsx"), /Pick your state/);
  match(source("components/tv/home/HomeMoney.tsx"), /FEC campaign money/);
  doesNotMatch(source("components/tv/home/HomeView.tsx"), /Kentucky/);
  doesNotMatch(source("components/tv/home/HomeMoney.tsx"), /Kentucky/);
  match(source("components/tv/client/ZipFinder.tsx"), /Open \{stateName\(match\.outside\)\}/);
  match(source("components/tv/client/ZipFinder.tsx"), /5-digit ZIP code/);
  match(source("components/map/StatePanel.tsx"), /Members of Congress, FEC filings and local offices/);
});

test("hub pages put a state picker first and label Kentucky-only sections", async () => {
  const races = await page(() => import("../src/app/races/page"));
  match(races, /Pick a state to see its U.S. House and Senate races and who filed with the FEC/);
  match(races, /Every U.S. Senate seat on the 2026 ballot/);
  match(races, /id="state-pick-races"/);
  ok(races.indexOf("state-pick-races") < races.indexOf("U.S. Senate races"));
  match(races, /href="\/races\/2026-senate-OH"/);
  match(races, /href="\/states\/tx#races"/);
  doesNotMatch(races, /Races to watch in Kentucky/);
  const candidates = await page(() => import("../src/app/candidates/page"));
  match(candidates, /Pick a state to see who filed with the FEC/);
  match(candidates, /id="state-pick-candidates"/);
  ok(candidates.indexOf("state-pick-candidates") < candidates.indexOf("House"));
  match(candidates, /href="\/states\/ca#races"/);
  doesNotMatch(candidates, /Kentucky’s ballot candidates/);
  const compare = await page(() => import("../src/app/compare/page"));
  match(compare, /Pick a state and race to see who filed/);
  match(compare, /id="state-pick-compare"/);
  match(compare, /href="\/races\/2026-senate-FL"/);
  const finance = await page(() => import("../src/app/finance/page"));
  match(finance, /What 2026 U.S. Senate and House campaigns reported to the Federal Election Commission \(FEC\)/);
  match(finance, /id="state-pick-finance"/);
  match(finance, /Most money raised/);
  const news = await page(() => import("../src/app/news/page"));
  match(news, /Headlines from the sources connected so far. Pick a state to see its news sites/);
  match(news, /id="state-pick-news"/);
  ok(news.indexOf("state-pick-news") < news.indexOf("House"));
  match(news, /href="\/states\/oh#news"/);
  doesNotMatch(news, /href="\/states\/ky\/ballot"/);
  const local = await page(() => import("../src/app/local/page"));
  match(local, /href="\/states\/oh#local"/);
  match(local, /href="\/states\/ky\?view=local#local"/);
  const ask = await page(() => import("../src/app/ask/page"));
  match(ask, /Ask about candidates, members of Congress, local offices and elections in all 50 states/);
});

test("coverage lists working other-state records and planned ballots separately", async () => {
  const { coverage } = await sourceDirectory();
  ok(coverage.some((row) => row[0] === "Other states: Congress, FEC filings, local offices" && row[1] === "working"));
  ok(coverage.some((row) => row[0] === "Other states: certified ballots and positions" && row[1] === "planned"));
  equal(coverage.some((row) => row[0] === "Other states"), false);
});

function chatPost(body: unknown): Request {
  return new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.40" }, body: JSON.stringify(body) });
}

function chatDeps(repo: MemoryVoterRepository): ChatDeps {
  return {
    env: { CANDATE_CHAT_ENABLED: "true", CANDATE_API_KEY: "server-only-key" },
    now: new Date("2026-10-26T12:00:00.000Z"),
    repository: () => repo,
    converse: async () => {
      throw new Error("model should not be called");
    },
    siteRoot: "https://voter.example",
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 20, windowMs: 60_000 }),
  };
}

test("an Ohio filer links to its race in chat and a Kentucky ballot candidate still links to a profile", async () => {
  const repo = new MemoryVoterRepository();
  await repo.upsertRace({ raceId: "2026-senate-OH", office: "senate", cycle: 2026, state: "OH", district: null, title: "U.S. Senate, Ohio", jurisdiction: "Ohio", sourceUrl: "https://www.fec.gov/data/candidates/?election_year=2026&office=S&state=OH", updatedAt: "2026-10-26T00:00:00.000Z" });
  await repo.upsertCandidate({ candidateId: "S6OH00123", raceId: "2026-senate-OH", displayName: "Jane Marie Filer", nameAsFiled: "FILER, JANE MARIE", office: "senate", partyAffiliation: "DEM", fecCandidateId: "S6OH00123", sourceUrl: "https://www.fec.gov/data/candidate/S6OH00123/", sourceLoadedAt: "2026-10-26 04:00:00", updatedAt: "2026-10-26T05:00:00.000Z" });
  await repo.upsertCandidate({ candidateId: "S6KY00286", raceId: "2026-senate-KY", displayName: "Andy Barr", nameAsFiled: "BARR, ANDY", office: "senate", partyAffiliation: "REP", fecCandidateId: "S6KY00286", sourceUrl: "https://www.fec.gov/data/candidate/S6KY00286/", sourceLoadedAt: "2026-10-26 04:00:00", updatedAt: "2026-10-26T05:00:00.000Z" });
  const deps = chatDeps(repo);
  const ohio = await postChat(chatPost({ message: "Who is running for U.S. Senate in Ohio in 2026?" }), deps);
  equal(ohio.status, 200);
  const ohioBody = await ohio.json();
  match(ohioBody.answer_markdown, /Jane Marie Filer/);
  match(ohioBody.answer_markdown, /\]\(\/races\/2026-senate-OH\)/);
  doesNotMatch(ohioBody.answer_markdown, /\/candidates\/S6OH00123/);
  const kentucky = await postChat(chatPost({ message: "Who is running for U.S. Senate in Kentucky in 2026?" }), deps);
  equal(kentucky.status, 200);
  const kentuckyBody = await kentucky.json();
  match(kentuckyBody.answer_markdown, /\]\(\/candidates\/S6KY00286\)/);
  const ohioTool = await executeChatTool("get_candidate", { candidateId: "S6OH00123" }, { now: new Date("2026-10-26T12:00:00.000Z"), repo, env: {}, root: "https://voter.example" });
  ok(ohioTool.ok);
  match(JSON.stringify(ohioTool.sources), /\/races\/2026-senate-OH/);
  doesNotMatch(JSON.stringify(ohioTool.sources), /\/candidates\/S6OH00123/);
  match(JSON.stringify(ohioTool.sources), /fec\.gov\/data\/candidate\/S6OH00123/);
  const kentuckyTool = await executeChatTool("get_candidate", { candidateId: "S6KY00286" }, { now: new Date("2026-10-26T12:00:00.000Z"), repo, env: {}, root: "https://voter.example" });
  ok(kentuckyTool.ok);
  match(JSON.stringify(kentuckyTool.sources), /\/candidates\/S6KY00286/);
});

const ohioPlace: AffectsPlace = {
  zip: "43215",
  state: "OH",
  precision: "address",
  missing: [],
  areas: {
    county: [{ id: "39049", name: "Franklin County" }],
    city: [{ id: "3918000", name: "Columbus city" }],
    school: [],
    stateSenate: [],
    stateHouse: [],
    congress: [{ id: "3903", name: "Congressional District 3", number: "3" }],
  },
};

test("local links work for one verified non-Kentucky fixture and ambiguous matches return none", async () => {
  const linked = await linkAffectsPlace(ohioPlace);
  match(linked.areas.county[0]?.href ?? "", /franklincountyohio/);
  match(linked.areas.city[0]?.href ?? "", /columbus\.gov/);
  const split = await linkAffectsPlace({ ...ohioPlace, areas: { ...ohioPlace.areas, city: [{ id: "1", name: "Columbus city" }, { id: "2", name: "Bexley city" }] } });
  equal(split.areas.city[0]?.href, undefined);
  equal(split.areas.city[1]?.href, undefined);
  const parish = await linkAffectsPlace({
    ...ohioPlace,
    zip: "70737",
    state: "LA",
    areas: { ...ohioPlace.areas, county: [{ id: "22005", name: "Ascension Parish" }], city: [] },
  });
  match(parish.areas.county[0]?.href ?? "", /ascensionparish/);
  const borough = await linkAffectsPlace({
    ...ohioPlace,
    zip: "99501",
    state: "AK",
    areas: { ...ohioPlace.areas, county: [{ id: "02013", name: "Aleutians East Borough" }], city: [] },
  });
  match(borough.areas.county[0]?.href ?? "", /aleutianseast/);
  const guadalupe = await linkAffectsPlace({
    ...ohioPlace,
    zip: "78626",
    state: "TX",
    areas: { ...ohioPlace.areas, county: [{ id: "48187", name: "Guadalupe County" }], city: [] },
  });
  equal(guadalupe.areas.county[0]?.href, undefined);
  doesNotMatch(guadalupe.areas.county[0]?.href ?? "", /county-clerk\.net|New%20Mexico|New Mexico/i);
  const chittenden = await linkAffectsPlace({
    ...ohioPlace,
    zip: "05401",
    state: "VT",
    areas: { ...ohioPlace.areas, county: [{ id: "50007", name: "Chittenden County" }], city: [] },
  });
  equal(chittenden.areas.county[0]?.href, undefined);
  doesNotMatch(chittenden.areas.county[0]?.href ?? "", /court\.co\.chittenden\.vt\.us/i);
  equal(websiteHref("www.county-clerk.net/countyclerk.asp?state=New%20Mexico&county=Guadalupe", "TX"), null);
  equal(websiteHref("court.co.chittenden.vt.us/superior/", "VT"), null);
  match(websiteHref("www.franklincountyohio.gov", "OH") ?? "", /franklincountyohio/);
  const markup = renderToStaticMarkup(h(Coverage, { place: linked, level: "all" }));
  match(markup, /franklincountyohio/);
  match(markup, /columbus\.gov/);
  match(markup, /These official sites are where to look for them/);
  match(markup, /href="\/states\/oh#local"/);
  doesNotMatch(markup, /Kentucky General Assembly/);
  const form = renderToStaticMarkup(h(LocationForm, { zip: "43215", street: "", pending: false, result: { ok: true, place: linked }, onZip() {}, onStreet() {}, onSubmit() {} }));
  match(form, /See who filed in Ohio/);
  match(form, /href="\/states\/oh"/);
  match(form, /placeholder="5-digit ZIP code"/);
  const empty = renderToStaticMarkup(h(Coverage, { place: null, level: "all" }));
  match(empty, /Add your ZIP code to see official links for your area/);
  doesNotMatch(empty, /Kentucky General Assembly/);
});

test("each county-equivalent has at most one county government row", async () => {
  for (const code of STATE_CODES) {
    const pending = loadGovernments(code);
    ok(pending, code);
    const loaded = await pending!;
    const category = loaded.file.categories.indexOf("county");
    const counts = new Map<number, number>();
    for (const row of loaded.file.rows) {
      if (row[2] !== category || row[1] < 0) continue;
      counts.set(row[1], (counts.get(row[1]) ?? 0) + 1);
    }
    for (const [index, count] of counts) equal(count, 1, `${code} ${loaded.file.counties[index]}`);
  }
});
