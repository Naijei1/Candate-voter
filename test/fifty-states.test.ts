import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  DEFAULT_STATE,
  enabledStates,
  federalRaceIds,
  fullGuideStates,
  hasFullGuide,
  isStateCode,
  STATE_CODES,
  stateConfig,
  stateForFederalRaceId,
  stateFromParam,
  statePath,
} from "../src/lib/states";
import { stateRows } from "../src/components/tv/StateExplorer";
import { localOffices } from "../src/lib/local/offices";
import { federalAskQuestions } from "../src/lib/chat/state-copy";

test("the registry lists the 50 states, AL to WY, and Kentucky alone has the full guide", () => {
  assert.equal(STATE_CODES.length, 50);
  assert.equal(new Set(STATE_CODES).size, 50);
  assert.equal(DEFAULT_STATE, "KY");
  assert.deepEqual(fullGuideStates().map((state) => state.code), ["KY"]);
  assert.equal(hasFullGuide(stateConfig("KY")), true);
  assert.equal(hasFullGuide(stateConfig("CA")), false);
  for (const state of enabledStates()) {
    assert.equal(state.enabled, true, state.code);
    assert.equal(statePath(state), `/states/${state.code.toLowerCase()}`);
    assert.match(state.electionOffice.href, /^https:\/\//, state.code);
    assert.match(state.voterInfo.href, /^https:\/\//, state.code);
    assert.ok(state.houseDistricts >= 1 && state.houseDistricts <= 52, state.code);
    if (!hasFullGuide(state)) {
      assert.equal(state.results, null, state.code);
      assert.equal(state.filings, null, state.code);
      assert.equal(state.map.counties, null, state.code);
      assert.deepEqual(state.quickCounties, []);
    }
  }
  const seats = enabledStates().reduce((total, state) => total + state.houseDistricts, 0);
  assert.equal(seats, 435);
});

test("state facts for Kentucky, California, New York, Texas and Wyoming", () => {
  assert.equal(stateConfig("KY").houseDistricts, 6);
  assert.equal(stateConfig("CA").houseDistricts, 52);
  assert.equal(stateConfig("NY").houseDistricts, 26);
  assert.equal(stateConfig("TX").houseDistricts, 38);
  assert.equal(stateConfig("WY").houseDistricts, 1);
  assert.deepEqual(federalRaceIds(stateConfig("WY"), 2026), ["2026-senate-WY", "2026-house-WY-00"]);
  assert.equal(federalRaceIds(stateConfig("CA"), 2026).at(-1), "2026-house-CA-52");
  assert.equal(stateForFederalRaceId("2026-house-TX-38")?.code, "TX");
  assert.equal(stateForFederalRaceId("2026-house-TX-39"), null);
  assert.equal(stateForFederalRaceId("2026-house-WY-00")?.code, "WY");
  assert.equal(stateForFederalRaceId("2026-house-NY-00"), null);
  assert.equal(stateForFederalRaceId("2026-senate-DC"), null);
});

test("state params accept postal codes in any case and reject other places", () => {
  assert.equal(stateFromParam("ny"), "NY");
  assert.equal(stateFromParam("WY"), "WY");
  assert.equal(stateFromParam(["ca", "tx"]), "CA");
  assert.equal(stateFromParam("dc"), null);
  assert.equal(stateFromParam("pr"), null);
  assert.equal(stateFromParam("kentucky"), null);
  assert.equal(stateFromParam(undefined), null);
  assert.equal(isStateCode("GU"), false);
});

test("every state on the U.S. map is a link to its state page, with Kentucky marked as the full guide", () => {
  const rows = stateRows();
  assert.equal(rows.length, 50);
  for (const row of rows) assert.equal(row.href, `/states/${row.code.toLowerCase()}`, row.code);
  assert.deepEqual(rows.filter((row) => row.covered).map((row) => row.code), ["KY"]);
});

test("each state page has a local office inventory, a news directory and a section to land on", () => {
  const news = JSON.parse(readFileSync("data/state-news-sources.json", "utf8")) as Record<string, unknown>;
  for (const code of STATE_CODES) {
    assert.ok(localOffices(code)?.offices.length, code);
    assert.ok(news[stateConfig(code).name], code);
  }
  const page = readFileSync("src/app/states/[state]/page.tsx", "utf8");
  for (const id of ['id="local"', 'id="news"']) assert.ok(page.includes(id), id);
  // v20: the one Coming next note per page is the NextNote component (label, then a sentence).
  assert.match(page, /<NextNote>/);
  assert.match(readFileSync("src/components/tv/bits.tsx", "utf8"), /Coming next/);
  const federal = readFileSync("src/components/tv/Federal.tsx", "utf8");
  for (const id of ['id="delegation"', 'id="races"']) assert.ok(federal.includes(id), id);
});

test("Ask suggestions for a state without the full guide only ask what its records answer", () => {
  const ny = federalAskQuestions(stateConfig("NY"));
  assert.deepEqual(ny, [
    "Who are New York's U.S. Senators?",
    "Who has filed to run for the U.S. House in New York?",
    "What local offices do voters elect in New York?",
    "Where can I find New York's official election website?",
  ]);
  assert.match(federalAskQuestions(stateConfig("WY"))[1] ?? "", /Wyoming's at-large U\.S\. House seat/);
  for (const question of ny) assert.doesNotMatch(question, /Kentucky|Barr|Comer|District 6|stand on/);
  assert.match(readFileSync("src/app/ask/page.tsx", "utf8"), /hasFullGuide\(state\) \? SAMPLE_QUESTIONS : federalAskQuestions\(state\)/);
});
