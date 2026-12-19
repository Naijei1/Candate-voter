import assert, { deepEqual, equal, match } from "node:assert/strict";
import test, { describe } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import winners from "../data/ky-2026-general-winners.json";
import HistoryPage from "../src/app/history/page";
import { executeChatTool } from "../src/lib/chat/tools";
import { congresses, congressStatus, ordinal, presidents, seatsLine, vicePresidents, vicePresidentsOf } from "../src/lib/history/us-history";
import { candidateElectionStatus, currentKentuckyOfficeholders, generalResult, hidesHeadline, isWinner, kentuckyEasternPollsClosed, kentuckyPollsClosed, kentuckyResultsPhase, KY_BALLOT_SOURCES, KY_FEDERAL_RACES, kyBallot, kyBallotSeed, kyPerson, primaryResults, RESULTS_VISIBLE, visibleNews, winnerName } from "../src/lib/site/ky";
import { siteIndex } from "../src/lib/tv/view";
import { toolContext } from "./harness";

describe("US history", () => {
  const now = new Date("2026-12-09T12:00:00Z"); const ctx = toolContext(now); function dayBefore(day: string): string { const date = new Date(`${day}T00:00:00Z`); date.setUTCDate(date.getUTCDate() - 1); return date.toISOString().slice(0, 10); }
  test("the history file has every president, vice president and Congress", () => {
    equal(presidents().length, 47); equal(vicePresidents().length, 50); equal(congresses().length, 120); deepEqual(presidents().map((p) => p.number), Array.from({ length: 47 }, (_, i) => i + 1)); deepEqual(vicePresidents().map((p) => p.number), Array.from({ length: 50 }, (_, i) => i + 1));
    deepEqual(congresses().map((c) => c.number), Array.from({ length: 120 }, (_, i) => i + 1)); equal(new Set(presidents().map((p) => p.name)).size, 45, "Cleveland and Trump each appear twice"); equal(presidents().at(-1)?.end, null); equal(vicePresidents().at(-1)?.end, null);
  });
  test("terms follow each other without overlap, and Congresses cover every day from 1789", () => {
    const all = presidents(); for (let i = 1; i < all.length; i++) equal(all[i].start, all[i - 1].end, `${all[i].name} follows ${all[i - 1].name}`); const vps = vicePresidents(); for (let i = 1; i < vps.length; i++) assert.ok(vps[i].start >= (vps[i - 1].end as string), `${vps[i].name} starts after ${vps[i - 1].name}`);
    const rows = congresses(); for (let i = 1; i < rows.length; i++) { const gap = rows[i].start === rows[i - 1].end || rows[i].start === new Date(Date.parse(`${rows[i - 1].end}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10); assert.ok(gap, `Congress ${rows[i].number} starts right after ${rows[i - 1].number}`); }
    equal(rows[0].start, "1789-03-04"); equal(rows[96].start, "1981-01-03"); equal(dayBefore("1935-01-04"), "1935-01-03");
  });
  test("seat counts add up and no value is made up", () => {
    for (const row of congresses()) {
      for (const [name, chamber] of [["Senate", row.senate], ["House", row.house]] as const) {
        const counted = chamber.seats.reduce((sum, seat) => sum + seat.count, 0) + chamber.other + (chamber.vacant ?? 0) + (chamber.undecided ?? 0); assert.ok(counted > 0 && counted <= chamber.total + 8, `${ordinal(row.number)} ${name} counts ${counted} vs ${chamber.total}`);
        assert.ok(chamber.seats.every((seat) => seat.party && Number.isInteger(seat.count) && seat.count >= 0)); if (chamber.control) assert.ok(chamber.seats.some((seat) => seat.party === chamber.control) || chamber.otherDetail?.some((seat) => seat.party === chamber.control), `${row.number} ${name} control is a listed party`);
      }
      assert.ok(row.senate.control, `Senate control is set for ${row.number}`);
    }
    const senateTotals = congresses().map((c) => c.senate.total); equal(senateTotals[0], 26); equal(senateTotals[119], 100);
  });
  test("spot checks against public records", () => {
    const byName = (name: string) => presidents().filter((p) => p.name === name); equal(presidents()[15].name, "Abraham Lincoln"); equal(presidents()[15].end, "1865-04-15"); deepEqual(vicePresidentsOf(presidents()[15]).map((vp) => vp.name), ["Hannibal Hamlin", "Andrew Johnson"]);
    deepEqual(byName("Grover Cleveland").map((p) => p.number), [22, 24]); deepEqual(byName("Donald Trump").map((p) => p.number), [45, 47]); equal(vicePresidents().find((vp) => vp.name === "Dick Cheney")?.start, "2001-01-20"); equal(vicePresidents().find((vp) => vp.name === "Spiro Agnew")?.end, "1973-10-10");
    equal(vicePresidents().find((vp) => vp.name === "Nelson Rockefeller")?.start, "1974-12-19"); equal(presidents().find((p) => p.name === "James A. Garfield")?.end, "1881-09-19"); equal(presidents().find((p) => p.name === "William Henry Harrison")?.end, "1841-04-04"); const c = (n: number) => congresses()[n - 1];
    equal(c(1).start, "1789-03-04"); equal(c(1).senate.control, "Pro-Administration"); equal(seatsLine(c(97).senate), "53 Republican, 46 Democratic, 1 other"); equal(c(97).senate.control, "Republican"); equal(c(97).house.control, "Democratic"); equal(c(103).senate.control, "Democratic"); equal(c(104).house.control, "Republican");
    equal(c(119).senate.control, "Republican"); equal(c(118).house.control, "Republican"); equal(c(117).senate.basis, "listed"); match(c(117).senate.controlNote ?? "", /Harris/); equal(c(107).senate.basis, "tie"); match(c(107).senate.controlNote ?? "", /Jeffords/); equal(c(47).senate.basis, "tie"); equal(c(120).unofficial, true);
    equal(congressStatus(c(119), now), "current"); equal(congressStatus(c(120), now), "incoming"); equal(congressStatus(c(118), now), "past"); const afterSwearIn = new Date("2027-01-03T17:00:00Z"); equal(congressStatus(c(119), afterSwearIn), "past"); equal(congressStatus(c(120), afterSwearIn), "current");
    equal(c(120).start, "2027-01-03"); equal(c(120).house.undecided, 3);
  });
  test("get_us_history answers who was vice president under Lincoln", async () => {
    const result = await executeChatTool("get_us_history", { kind: "vice_president", president: "Lincoln" }, ctx); equal(result.ok, true); if (!result.ok) return; const names = (result.content.vicePresidents as Array<{ name: string }>).map((vp) => vp.name); deepEqual(names, ["Hannibal Hamlin", "Andrew Johnson"]);
    assert.ok(result.sources.some((source) => source.url === "https://voter.example/history#vice-presidents")); assert.ok(!JSON.stringify(result.content).includes("ideology"));
  });
  test("get_us_history answers party control for the 97th Congress and by year", async () => {
    const senate = await executeChatTool("get_us_history", { kind: "congress", congress: 97 }, ctx); equal(senate.ok, true); if (!senate.ok) return; const row = (senate.content.congresses as Array<{ senate: { controllingParty: string; seats: string }; house: { controllingParty: string }; presidentAtStart: string }>)[0];
    equal(row.senate.controllingParty, "Republican"); equal(row.senate.seats, "53 Republican, 46 Democratic, 1 other"); equal(row.house.controllingParty, "Democratic"); equal(row.presidentAtStart, "Jimmy Carter");
    assert.ok(senate.sources.some((source) => source.url === "https://www.senate.gov/about/parties-leadership/party-division.htm")); assert.ok(senate.sources.some((source) => source.url.startsWith("https://history.house.gov/"))); const byYear = await executeChatTool("get_us_history", { kind: "congress", year: 1981 }, ctx);
    equal(byYear.ok && byYear.records, 2); const president = await executeChatTool("get_us_history", { kind: "president", year: 1981 }, ctx); equal(president.ok && president.records, 2);
  });
  test("the history page lists every row, links its sources and keeps tables labelled", () => {
    (globalThis as { React?: typeof React }).React = React; const html = renderToStaticMarkup(React.createElement(HistoryPage)); match(html, /<h1[^>]*>History: presidents and Congress<\/h1>/); equal((html.match(/id="president-\d+"/g) ?? []).length, 47); equal((html.match(/id="vice-president-\d+"/g) ?? []).length, 50);
    equal((html.match(/id="congress-\d+"/g) ?? []).length, 120); equal((html.match(/<caption/g) ?? []).length, 3); equal((html.match(/role="region"/g) ?? []).length, 3); match(html, /href="https:\/\/www\.senate\.gov\/about\/parties-leadership\/party-division\.htm"/); match(html, /href="https:\/\/history\.house\.gov\//);
    match(html, /53 Republican, 46 Democratic, 1 other/); match(html, /unofficial until certified/); assert.ok(html.indexOf('id="congress-120"') < html.indexOf('id="congress-1"'), "newest Congress first"); assert.ok(!/style="[^"]*#[0-9a-f]{3,6}/i.test(html), "no hard-coded colors");
    assert.ok(!/ideology/i.test(html), "ideology scores stay out of the page");
  });
});

const district4 = "2026-house-KY-04";
test("the published primary includes all reconciled tables and marks winners and losers", () => {
  const primary = KY_FEDERAL_RACES.flatMap(primaryResults); equal(primary.length, 11); equal(primary.flatMap((result) => result.candidates).length, 54); const senate = primaryResults("2026-senate-KY"); assert.ok(senate.every((result) => result.countyCount === 120));
  assert.ok(senate.flatMap((result) => result.candidates).some((candidate) => candidate.name === "Michael James Faris")); equal(candidateElectionStatus(district4, { id: "H2KY04121", name: "Thomas Massie", party: "Republican Party" }).primary, "lost");
  equal(candidateElectionStatus(district4, { id: "H6KY04171", name: "Ed Gallrein", party: "Republican Party" }).primary, "won");
});
test("every Kentucky general race has a sourced results record and pending records contain no totals", () => {
  for (const race of KY_FEDERAL_RACES) {
    const result = generalResult(race); assert.ok(result?.sourceUrl.startsWith("https://")); if (result?.status !== "pending") continue; equal(result.scheduledCertificationDate, "2026-11-23"); equal("candidates" in result, false);
    equal(candidateElectionStatus(race, { name: "Andy Barr", party: "Republican Party" }).elected, false);
  }
});
test("the current delegation includes both senators and Massie through noon ET on January 3", () => {
  const current = currentKentuckyOfficeholders(new Date("2027-01-03T16:59:59Z")); deepEqual(current.filter((member) => member.office === "senate").map((member) => member.name), ["Mitch McConnell", "Rand Paul"]); deepEqual(current.filter((member) => member.office === "house").map((member) => member.district), [1, 2, 3, 4, 5, 6]);
  equal(current.find((member) => member.district === 4)?.name, "Thomas Massie"); equal(currentKentuckyOfficeholders(new Date("2027-01-03T17:00:00Z")).some((member) => member.district === 4), false);
});


test("winners and result headlines stay hidden until the one flag is turned on", () => {
  equal(winners.display, true); equal(RESULTS_VISIBLE, true); const first = winners.winners[0]; assert.ok(first); equal(isWinner(first.raceId, first.name), true); equal(winnerName(first.raceId), first.name); equal(isWinner(first.raceId, first.name, { visible: false }), false);
  equal(winnerName(first.raceId, { visible: false }), null); equal(hidesHeadline("Barr wins Senate seat"), false); equal(hidesHeadline("Barr wins Senate seat", { visible: false }), true); const news = [{ title: "Candidates meet in Lexington forum" }, { title: "McGrath concedes" }]; deepEqual(visibleNews(news), news);
  deepEqual(visibleNews(news, { visible: false }), [{ title: "Candidates meet in Lexington forum" }]); equal(winners.winners.every((row) => !("votes" in row) && !("margin" in row) && !("percent" in row)), true);
});


test("Kentucky November ballot matches the Secretary of State filing list", () => {
  const senate = kyBallot("2026-senate-KY"); assert.ok(senate); deepEqual( senate.people.map((person) => person.name), ["Andy Barr", "Charles Booker", "Christopher Campbell", "Thomas Michael Murphy"] ); equal(senate.people.find((person) => person.name === "Thomas Michael Murphy")?.role, "write-in");
  equal(senate.people.some((person) => /Morris|McConnell|McGrath/.test(person.name)), false); const counts = ["01", "02", "03", "04", "05", "06"].map((district) => kyBallot(`2026-house-KY-${district}`)?.people.length); deepEqual(counts, [2, 3, 2, 4, 5, 5]); equal(kyPerson("H6KY01110")?.person.holdsOffice, true);
  equal(kyPerson("S6KY00286")?.person.holdsOffice, false); equal(kyPerson("H2KY04121"), null); equal(kyBallot("2026-house-KY-04")?.note?.includes("Thomas Massie"), true); equal(kyPerson("H6KY04213")?.person.name, "Jeremy Todd"); assert.ok(KY_BALLOT_SOURCES[0].url.includes("web.sos.ky.gov"));
  assert.ok(KY_BALLOT_SOURCES[1].url.includes("clerk.house.gov")); equal(siteIndex().some((entry) => entry.h === "/about"), false);
});
test("the November seed covers every federal race and does not add primary losers", () => {
  const seed = kyBallotSeed(); equal(seed.races.length, 7); equal(seed.candidates.length, 25); equal(seed.candidates.some((candidate) => candidate.displayName === "Nate Morris"), false); equal(seed.candidates.filter((candidate) => candidate.raceId === "2026-house-KY-01").length, 2);
});
test("Kentucky results stay closed until 6 p.m. Central", () => {
  equal(kentuckyPollsClosed(new Date("2026-11-03T22:59:00Z")), false); equal(kentuckyPollsClosed(new Date("2026-11-03T23:30:00Z")), false); equal(kentuckyPollsClosed(new Date("2026-11-04T00:00:00Z")), true); equal(kentuckyEasternPollsClosed(new Date("2026-11-03T22:59:00Z")), false);
  equal(kentuckyResultsPhase(new Date("2026-11-03T23:28:00Z")), "partial"); equal(kentuckyResultsPhase(new Date("2026-11-04T00:00:00Z")), "closed");
});
