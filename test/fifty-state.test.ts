import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React, { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { dynamicParams, generateStaticParams } from "../src/app/states/[state]/page";
import { FilingsFallback } from "../src/components/tv/FilingsFallback";
import { isCdFeatureCollection, outlineMap } from "../src/lib/geo";
import { expectedRaceById, fullGuideStates, houseDistrictCodes, STATE_CODES, stateConfig, type FederalStateConfig } from "../src/lib/model";
import { expectedContests, fecStateSearchUrl } from "../src/lib/stateContests";
import { Coverage } from "../src/components/tv/client/affects/Coverage";
import { LocationForm } from "../src/components/tv/client/affects/LocationForm";
import { linkAffectsPlace } from "../src/lib/affects/links";
import type { AffectsPlace } from "../src/lib/affects/types";
import { executeChatTool, postChat, type ChatDeps } from "../src/lib/chat";
import { loadGovernments, websiteHref } from "../src/lib/officials";
import { createRateLimiter, MemoryVoterRepository } from "../src/lib/store";
import { federalRecordsFor } from "../src/lib/view";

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
