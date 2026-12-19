import assert from "node:assert/strict";
import test from "node:test";
import { shortMoney } from "../src/lib/finance/model";
import { longDayLabel } from "../src/lib/format";
import { stateConfig } from "../src/lib/states";
import { answerQuestion } from "../src/lib/tv/ask";
import { electionStatus } from "../src/lib/tv/election";
import { HOME_NAV, MOBILE_TAB_IDS, SECTIONS, PRIMARY, MORE, sectionOf } from "../src/lib/tv/nav";
import { partyInfo } from "../src/lib/tv/party";
import { siteIndex } from "../src/lib/tv/site-index";
import { MOBILE_TABS } from "../src/components/layout/MobileNavigation";

test("header, phone menu and tab bar share one list of section names", () => {
  assert.deepEqual( SECTIONS.map((item) => item.label), ["Election Map", "AI Tool", "News", "Finances", "Races to Watch", "Compare", "Affects Me", "Podcast & Videos", "Ballot Measures"] );
  assert.deepEqual(MOBILE_TABS.map((tab) => tab.href), [HOME_NAV.href, ...MOBILE_TAB_IDS.map((id) => SECTIONS.find((item) => item.id === id)?.href)]);
  assert.deepEqual(PRIMARY.map(item => item.id), ["map", "ask", "news", "money", "compare"]);
  assert.deepEqual(MORE.map(item => item.href), ["/races", "/affects-me", "/videos", "/measures"]);
  for (const item of MORE) assert.equal(sectionOf(item.href), item.id);
  assert.equal(siteIndex().some((entry) => /^\/(polls|measures)$/.test(entry.h)), false);
});

test("Where to vote links only to the state's official voter lookup", () => { const state = stateConfig(); assert.equal(state.voterInfo.href, "https://vrsws.sos.ky.gov/VIC/Default.aspx"); const answer = answerQuestion("Where do I vote?"); assert.deepEqual(answer.sources, [{ label: state.voterInfo.label, url: state.voterInfo.href }]); });

test("the election status line uses plain dates", () => {
  const state = stateConfig();
  assert.equal(longDayLabel("2026-11-03"), "Tuesday, November 3, 2026");
  const after = electionStatus(state, new Date("2026-11-28T12:00:00Z"));
  assert.equal(after.over, true);
  assert.equal(after.text, "Kentucky’s general election was Tuesday, November 3, 2026. It is over.");
  assert.equal(electionStatus(state, new Date("2026-10-01T12:00:00Z")).over, false);
});

test("plain words: party names and money amounts", () => { assert.equal(partyInfo("Republican").tag, "Republican"); assert.equal(partyInfo("Democratic").tag, "Democratic"); assert.equal(shortMoney(12_476_747.89), "$12.5 million"); assert.equal(shortMoney(2_000_000), "$2 million"); assert.equal(shortMoney(48_210), "$48,000"); });
