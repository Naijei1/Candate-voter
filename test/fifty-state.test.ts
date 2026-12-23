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
import { MemoryVoterRepository } from "../src/lib/store";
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
