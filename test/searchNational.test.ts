import { deepEqual, equal, ok } from "node:assert/strict";
import test from "node:test";
import { federalAskQuestions, STATE_CODES, stateConfig } from "../src/lib/model";
import { CHAT_SYSTEM_PROMPT } from "../src/lib/chat";
import { groupResults } from "../src/lib/search/client";
import { fullIndex } from "../src/lib/search/siteIndex";
import { searchIndex } from "../src/lib/search/score";
import { keyIntent } from "../src/components/search/useSearchBox";
import { delegationFor, SENATE_GAP_NOTE } from "../src/lib/officials";
import { nationalQuestions } from "../src/lib/national";

const asOf = new Date("2026-12-24T12:00:00Z");
const index = fullIndex(asOf);

function hits(query: string) {
  return searchIndex(index, query, 30);
}

test("national search finds members, governors, races and nicknames", () => {
  const morelle = hits("Morelle");
  ok(morelle.some((row) => row.t.includes("Morelle") && row.h === "/races/2026-house-NY-25"));
  const joseph = hits("Joseph Morelle");
  ok(joseph.some((row) => row.t.includes("Morelle") && row.h === "/races/2026-house-NY-25"));
  const schumer = hits("Schumer");
  ok(schumer.some((row) => row.t.includes("Schumer") && row.h === "/states/ny#delegation"));
  const chuck = hits("Chuck Schumer");
  ok(chuck.some((row) => row.t.includes("Schumer") && row.h === "/states/ny#delegation"));
  const hochul = hits("Hochul");
  ok(hochul.some((row) => row.t.includes("Hochul") && row.h === "/states/ny#governor"));
  const barr = hits("Barr");
  ok(barr.some((row) => /Barr/.test(row.t)));
  const booker = hits("Booker");
  ok(booker.some((row) => /Booker/.test(row.t)));
  const ny25 = hits("NY-25");
  ok(ny25.some((row) => row.h === "/races/2026-house-NY-25"));
  const york = hits("New York");
  const state = york.find((row) => row.h === "/states/ny");
  equal(state?.s, "Members, races and filings");
  ok(york.some((row) => row.g === "Officials"));
  ok(york.some((row) => row.g === "Races" && row.h.startsWith("/races/2026-") && row.h.includes("NY")));
});

test("index links stay internal and officials never land in States", () => {
  for (const row of index) {
    ok(row.h.startsWith("/"), row.h);
    ok(!/^https?:/i.test(row.h), row.h);
  }
  const grouped = groupResults(index.filter((row) => row.g === "Officials" || row.h.startsWith("/states/")), 50);
  const states = grouped.find((group) => group.label === "States");
  ok(states);
  ok(states.rows.every((row) => row.g === "Pages" && row.h.startsWith("/states/")));
  ok(!states.rows.some((row) => row.g === "Officials"));
  const officials = grouped.find((group) => group.label === "Officials");
  ok(officials);
  ok(officials.rows.every((row) => row.g === "Officials"));
});

test("header Escape always blurs whether the list is open or closed", () => {
  equal(keyIntent("Escape", 0, true, "header"), "blur");
  equal(keyIntent("Escape", -1, false, "header"), "blur");
  equal(keyIntent("Escape", 0, true, "page"), "close");
  equal(keyIntent("Escape", -1, false, "page"), "native");
});

test("every state has two senators or a gap note on Dec 24, 2026", () => {
  for (const code of STATE_CODES) {
    const delegation = delegationFor(code, asOf);
    ok(delegation.senators.length === 2 || delegation.openSenateSeats.length > 0, code);
    if (delegation.openSenateSeats.length) equal(SENATE_GAP_NOTE, "Our records do not show a current senator for one of this state's two seats.");
  }
  const ohio = delegationFor("OH", asOf);
  deepEqual(ohio.senators.map((member) => member.name).sort(), ["Bernie Moreno", "Sherrod Brown"]);
  equal(ohio.openSenateSeats.length, 0);
});

test("ask presets and prompt stay on THE VOTE pages", () => {
  for (const code of STATE_CODES) {
    for (const question of federalAskQuestions(stateConfig(code))) equal(/website/i.test(question), false, question);
  }
  for (const question of nationalQuestions()) equal(/website/i.test(question), false, question);
  equal(federalAskQuestions(stateConfig("CA"))[3], "Who is California's governor?");
  ok(CHAT_SYSTEM_PROMPT.includes("Never tell users to check an outside website."));
  ok(CHAT_SYSTEM_PROMPT.includes("name a THE VOTE page"));
});
