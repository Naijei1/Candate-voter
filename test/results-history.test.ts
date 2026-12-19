import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import React from "react";
import HistoryPage from "../src/app/history/page";
import fixture from "./fixtures/ky-sbe-certifications.json";
import winners from "../data/ky-2026-general-winners.json";
import { memoryRepo, type MemoryVoterRepository, toolContext } from "./harness";
import { renderToStaticMarkup } from "react-dom/server";
import { postChat, type ChatDeps, CHAT_SYSTEM_PROMPT } from "../src/lib/chat/pipeline";
import { CHAT_TOOL_SPECS, executeChatTool } from "../src/lib/chat/tools";
import { type ConverseFn, type ConverseResponse } from "../src/lib/chat/types";
import { createRateLimiter } from "../src/lib/chat/rate-limit";
import { congresses, congressesInYear, congressStatus, nameMatches, ordinal, presidents, presidentsInYear, seatsLine, vicePresidents, vicePresidentsOf, HISTORY_RETRIEVED_AT } from "../src/lib/history/us-history";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generalCertificateFixture } from "./fixtures/ky-2026-general-certificate";
import { importResults, readSbeReports, replaceCertifiedResults } from "../scripts/import-certified-results";
import { candidateElectionStatus, generalResult, KY_FEDERAL_RACES, primaryResults } from "../src/lib/site/certified-results";
import { kyBallot, KY_BALLOT_SOURCES, kyBallotSeed, kyPerson } from "../src/lib/site/ky-ballot";
import { currentKentuckyOfficeholders } from "../src/lib/site/ky-officeholders";
import { ExtLink } from "../src/components/tv/ExtLink";
import { breakdownFromTotals, FUNDING_PARTS, fundingRows, fundingSegments } from "../src/lib/finance/breakdown";
import { countyNamed, stateMap } from "../src/lib/geo/state-maps";
import { stateConfig } from "../src/lib/states";
import { answerQuestion } from "../src/lib/tv/ask";
import { allPeople, allRaces } from "../src/lib/tv/people";
import { hidesHeadline, isWinner, RESULTS_VISIBLE, visibleNews, winnerName } from "../src/lib/tv/results-gate";
import { shortLine } from "../src/lib/tv/short-line";
import { siteIndex } from "../src/lib/tv/site-index";
import { existsSync } from "node:fs";
import { kentuckyEasternPollsClosed, kentuckyPollsClosed, kentuckyResultsPhase } from "../src/lib/site/ky-results";
import { careerTimeline, linkLabel, profileFor } from "../src/lib/site/profiles";
import { matchScore, portraitFor, stanceIssues, stancesFor } from "../src/lib/site/stances";
import { kyStatewide } from "../src/lib/site/ky-statewide";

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
  test("year and name helpers", () => {
    deepEqual(presidentsInYear(1861).map((p) => p.name), ["James Buchanan", "Abraham Lincoln"]); deepEqual(congressesInYear(1981).map((x) => x.number), [96, 97]); deepEqual(congressesInYear(2027).map((x) => x.number), [119, 120]); assert.ok(nameMatches("Abraham Lincoln", "lincoln"));
    assert.ok(!nameMatches("Abraham Lincoln", "linc oln x")); equal(ordinal(1), "1st"); equal(ordinal(22), "22nd"); equal(ordinal(103), "103rd"); equal(ordinal(111), "111th");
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
  test("get_us_history filters by party and chamber without mixing party names", async () => {
    const result = await executeChatTool("get_us_history", { kind: "congress", party: "Republican", chamber: "senate", limit: 50 }, ctx); equal(result.ok, true); if (!result.ok) return; const rows = result.content.congresses as Array<{ number: number; senate: { controllingParty: string } }>; assert.ok(rows.length > 20);
    assert.ok(rows.every((item) => item.senate.controllingParty === "Republican")); assert.ok(!rows.some((item) => item.number === 8), "the 8th Senate was Democratic-Republican"); const both = await executeChatTool("get_us_history", { kind: "congress", party: "democrats", limit: 50 }, ctx);
    assert.ok(both.ok && (both.content.congresses as Array<{ number: number }>).some((item) => item.number === 111));
  });
  test("get_us_history rejects bad input and says nothing when nothing matches", async () => {
    for (const input of [{}, { kind: "senator" }, { kind: "congress", congress: 121 }, { kind: "congress", congress: 1.5 }, { kind: "president", year: 1700 }, { kind: "president", name: "x".repeat(200) }, { kind: "congress", chamber: "court" }, { kind: "president", limit: 0 }]) {
      const result = await executeChatTool("get_us_history", input, ctx); equal(result.ok, false, JSON.stringify(input));
    }
    for (const input of [{ kind: "president", year: 2050 }, { kind: "vice_president", year: 2027 }, { kind: "congress", year: 2029 }]) { const result = await executeChatTool("get_us_history", input, ctx); equal(result.ok, false, `${JSON.stringify(input)} is past the records`); }
    const lastYear = await executeChatTool("get_us_history", { kind: "congress", year: 2028 }, ctx); equal(lastYear.ok && lastYear.records, 1); const none = await executeChatTool("get_us_history", { kind: "president", name: "Nobody Atall" }, ctx); equal(none.ok && none.records, 0);
  });
  test("get_us_history returns the one term that matches a Congress, not every term by the same person", async () => {
    const result = await executeChatTool("get_us_history", { kind: "president", congress: 49 }, ctx); equal(result.ok, true); if (!result.ok) return; const rows = result.content.presidents as Array<{ number: number; vicePresidents: Array<{ name: string }> }>; deepEqual(rows.map((row) => row.number), [22]);
    deepEqual(rows[0].vicePresidents.map((vp) => vp.name), ["Thomas A. Hendricks"]); const second = await executeChatTool("get_us_history", { kind: "president", congress: 53 }, ctx); deepEqual(second.ok && (second.content.presidents as Array<{ number: number }>).map((row) => row.number), [24]);
  });
  test("the tool is registered and the prompt points to it", () => { const spec = CHAT_TOOL_SPECS.find((tool) => tool.name === "get_us_history"); assert.ok(spec); match(CHAT_SYSTEM_PROMPT, /get_us_history/); }); type Seen = Parameters<ConverseFn>[0];
  function model(steps: ConverseResponse[]): ConverseFn & { seen: Seen[] } {
    const seen: Seen[] = []; const fn = (async (input: Seen) => { seen.push({ ...input, messages: JSON.parse(JSON.stringify(input.messages)) }); const step = steps[seen.length - 1]; if (!step) throw new Error("unexpected converse call"); return step; }) as ConverseFn & { seen: Seen[] }; fn.seen = seen; return fn;
  }
  test("Ask calls get_us_history for a vice president question and the model sees the answer", async () => {
    const converse = model([ { stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: "t1", name: "get_us_history", input: { kind: "vice_president", president: "Lincoln" } } }] } }, { stopReason: "end_turn", message: { role: "assistant", content: [{ text: JSON.stringify({ answer_markdown: "Hannibal Hamlin, then Andrew Johnson.", sources: [], refused: false, mode: "factual" }) }] } }, ]);
    const chatDeps: ChatDeps = { env: { CANDATE_CHAT_ENABLED: "true" }, now, repository: memoryRepo, converse, siteRoot: "https://voter.example", dailyLimiter: { take: () => ({ ok: true }) }, rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }) };
    const response = await postChat( new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.77" }, body: JSON.stringify({ message: "Who was vice president under Lincoln?" }) }), chatDeps ); equal(response.status, 200);
    const body = (await response.json()) as { answer_markdown: string; refused: boolean }; equal(body.refused, false); match(body.answer_markdown, /Hamlin/); equal(converse.seen.length, 2); const toolResult = JSON.stringify(converse.seen[1]?.messages); match(toolResult, /Hannibal Hamlin/); match(toolResult, /Andrew Johnson/);
  });
  test("Ask keeps a history answer that names years when the Ask page sends cycle 2026 and a state", async () => {
    const text = "**Hannibal Hamlin** (1861–1865) and **Andrew Johnson** (1865) served under Lincoln.\n\nThe 97th Congress sat from 1981 to 1983. Republicans held the Senate in those years.";
    const converse = model([ { stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: "t1", name: "get_us_history", input: { kind: "vice_president", president: "Lincoln" } } }] } }, { stopReason: "end_turn", message: { role: "assistant", content: [{ text: JSON.stringify({ answer_markdown: text, sources: [{ title: "History: presidents and Congress — THE VOTE", url: "https://voter.example/history#vice-presidents", as_of: "2026-12-03" }], refused: false, mode: "factual" }) }] } }, ]);
    const chatDeps: ChatDeps = { env: { CANDATE_CHAT_ENABLED: "true" }, now, repository: memoryRepo, converse, siteRoot: "https://voter.example", dailyLimiter: { take: () => ({ ok: true }) }, rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }) };
    const response = await postChat( new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.78" }, body: JSON.stringify({ message: "Who was vice president under Lincoln?", cycle: 2026, state: "KY" }) }), chatDeps ); equal(response.status, 200);
    const body = (await response.json()) as { answer_markdown: string; sources: Array<{ url: string }> }; match(body.answer_markdown, /1861–1865/); match(body.answer_markdown, /97th Congress/); assert.ok(!/I can only use/.test(body.answer_markdown)); equal(body.sources.length, 1);
  });
  test("a history answer without usable model prose is not called an FEC summary and keeps its own as_of", async () => {
    const empty: ConverseResponse = { stopReason: "end_turn", message: { role: "assistant", content: [{ text: "" }] } };
    const converse = model([ { stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: "t1", name: "get_us_history", input: { kind: "vice_president", president: "Lincoln" } } }] } }, empty, empty ]);
    const chatDeps: ChatDeps = { env: { CANDATE_CHAT_ENABLED: "true" }, now, repository: () => {
      const repo = memoryRepo(); repo.getWatermark = async () => ({ updatedAt: "2026-12-08T22:00:00.000Z" }) as Awaited<ReturnType<MemoryVoterRepository["getWatermark"]>>; return repo;
    }, converse, siteRoot: "https://voter.example", dailyLimiter: { take: () => ({ ok: true }) }, rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }), };
    const response = await postChat( new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.79" }, body: JSON.stringify({ message: "Who was vice president under Lincoln?" }) }), chatDeps );
    const body = (await response.json()) as { answer_markdown: string; sources: Array<{ as_of: string }>; refreshedAt?: string }; assert.ok(!/FEC/.test(body.answer_markdown), body.answer_markdown); match(body.answer_markdown, /couldn.t find|couldn.t summarize/); assert.ok(!/^- \d+\./m.test(body.answer_markdown));
    equal(body.refreshedAt, undefined); assert.ok(body.sources.length > 0); assert.ok(body.sources.every((source) => source.as_of === HISTORY_RETRIEVED_AT), JSON.stringify(body.sources));
  });
  test("the history page lists every row, links its sources and keeps tables labelled", () => {
    (globalThis as { React?: typeof React }).React = React; const html = renderToStaticMarkup(React.createElement(HistoryPage)); match(html, /<h1[^>]*>History: presidents and Congress<\/h1>/); equal((html.match(/id="president-\d+"/g) ?? []).length, 47); equal((html.match(/id="vice-president-\d+"/g) ?? []).length, 50);
    equal((html.match(/id="congress-\d+"/g) ?? []).length, 120); equal((html.match(/<caption/g) ?? []).length, 3); equal((html.match(/role="region"/g) ?? []).length, 3); match(html, /href="https:\/\/www\.senate\.gov\/about\/parties-leadership\/party-division\.htm"/); match(html, /href="https:\/\/history\.house\.gov\//);
    match(html, /53 Republican, 46 Democratic, 1 other/); match(html, /unofficial until certified/); assert.ok(html.indexOf('id="congress-120"') < html.indexOf('id="congress-1"'), "newest Congress first"); assert.ok(!/style="[^"]*#[0-9a-f]{3,6}/i.test(html), "no hard-coded colors");
    assert.ok(!/ideology/i.test(html), "ideology scores stay out of the page");
  });
});

describe("Certified results", () => {
  const district4 = "2026-house-KY-04";
  test("reconciles real SBE primary tables including repeated headers on continuation pages", () => {
    const { verified: results, rejected } = readSbeReports(fixture.primary.text, "primary"); deepEqual(rejected, []); equal(results.length, 2); equal(results[0].countyCount, 35); deepEqual(results[0].pages, [2, 3]); deepEqual(results[0].candidates.map((person) => person.votes), [77678, 5068, 2774, 2645]);
    deepEqual(results[1].candidates, [ { name: "Ed Gallrein", party: "Republican Party", candidateId: "H6KY04171", votes: 57822, winner: true }, { name: "Thomas Massie", party: "Republican Party", candidateId: "H2KY04121", votes: 47539, winner: false } ]);
  });
  test("rejects a primary import with mismatched totals, duplicate counties, or shifted headers", () => {
    const { text, sourceUrl, retrievedAt } = fixture.primary;
    for (const [broken, reason] of [ [text.replace("Total Votes 77,678", "Total Votes 77,679"), /County sums disagree/], [text.replace("\nAllen ", "\nAdair "), /Duplicate county/], [text.replace("Total Votes 77,678 5,068 2,774 2,645\nJames R.", "Total Votes 77,678 5,068 2,774 2,645\nJames"), /Candidate header changed/] ] as const) {
      assert.throws(() => importResults(broken, "primary", null, sourceUrl, retrievedAt), reason);
    }
  });
  test("replaces results only after every expected contest reconciles", async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "ky-certified-import-test-")); t.after(() => rm(dir, { recursive: true, force: true })); const filename = "ky-certified-results.json"; const output = join(dir, filename); const existing = await readFile(new URL(`../data/${filename}`, import.meta.url), "utf8");
    await writeFile(output, existing); const { text, sourceUrl, retrievedAt } = fixture.primary;
    for (const [certificate, reason] of [ [text.replace("Total Votes 77,678", "Total Votes 77,679"), /County sums disagree/], [text, /Missing certified primary contests: .*2026-house-KY-04:Democratic Party/] ] as const) {
      await assert.rejects(replaceCertifiedResults(output, certificate, "primary", null, sourceUrl, retrievedAt), reason); equal(await readFile(output, "utf8"), existing); deepEqual(await readdir(dir), [filename]);
    }
    const date = "2026-11-23"; const generalInput = [generalCertificateFixture(), "general", date, fixture.general.sourceUrl, date] as const; const { results } = importResults(...generalInput); equal(await replaceCertifiedResults(output, ...generalInput), 7);
    deepEqual(JSON.parse(await readFile(output, "utf8")), [...KY_FEDERAL_RACES.flatMap(primaryResults), ...results]); deepEqual(await readdir(dir), [filename]);
  });
  test("reads the certified general layout including repeated write-in party columns", () => {
    const { verified, rejected } = readSbeReports(fixture.general.text, "general", 2024); deepEqual(rejected, []); equal(verified[0].countyCount, 1);
    deepEqual(verified[0].candidates.map(({ name, party, votes }) => [name, party, votes]), [ ["Morgan McGarvey", "Democratic Party", 203100], ["Mike Craven", "Republican Party", 124713], ["Daniel Cobble", "Write-in", 27], ["Jared Randall", "Write-in", 24] ]);
  });
  test("rejects historical and unofficial documents and requires a verified date for the general", () => {
    const source = fixture.general.sourceUrl; assert.throws(() => importResults(fixture.general.text, "general", "2026-11-23", source, "2026-11-23"), /official 2026 election/); assert.throws(() => importResults("Unofficial 2026 General Election Results", "general", "2026-11-23", source, "2026-11-23"), /official 2026 election/);
    assert.throws(() => importResults("Official 2026 General Election Results", "general", null, source, "2026-11-23"), /verified certification date/);
  });
  test("imports all seven general contests with ballot names and a verified certification date", () => {
    const text = generalCertificateFixture(); const source = fixture.general.sourceUrl; const date = "2026-11-23"; const retrievedAt = "2026-11-24"; const { results, rejected } = importResults(text, "general", date, source, retrievedAt); deepEqual(rejected, []); deepEqual(results.map(({ raceId }) => raceId), [...KY_FEDERAL_RACES]);
    for (const result of results) { equal(result.election, "general"); equal(result.certificationDate, date); deepEqual( result.candidates.map(({ name, candidateId }) => [name, candidateId]), kyBallot(result.raceId)!.people.filter(({ role }) => role === "nominee").map(({ name, id }) => [name, id]) ); }
    for (const invalidDate of [null, "2026-11-02", "2026-11-25", "2026-11-31"]) { assert.throws(() => importResults(text, "general", invalidDate, source, retrievedAt), /verified certification date/); }
  });
  test("rejects a general certificate missing a contest or a ballot nominee", () => {
    const date = "2026-11-23"; const source = fixture.general.sourceUrl; const missingContest = generalCertificateFixture().split("\f").slice(0, -1).join("\f"); assert.throws(() => importResults(missingContest, "general", date, source, date), /Missing certified general contests: 2026-house-KY-06/);
    const missingCandidate = generalCertificateFixture("Jeremy Todd"); assert.throws(() => importResults(missingCandidate, "general", date, source, date), /Verify omitted ballot candidates for 2026-house-KY-04: Jeremy Todd/);
  });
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
});

describe("Publication rules", () => {
  const DANGLING = /\b(?:the|a|an|of|to|for|in|on|at|by|with|and|or|but|his|her|their|its|our|that|this|these|those)$/i;
  test("compare lines are cut at a complete clause and keep the full text", () => {
    const long = "Says Congress should cap insulin at thirty-five dollars a month for every patient, and that drug makers should publish what they charge other countries for the same medicine."; const line = shortLine(long); equal(line.cut, true); equal(line.full, long); assert.ok(long.startsWith(line.short), line.short);
    equal(DANGLING.test(line.short), false, line.short); assert.ok(line.short.split(/\s+/).length <= 20); const brief = shortLine("Supports term limits for Congress."); deepEqual(brief, { short: "Supports term limits for Congress", cut: false, full: "Supports term limits for Congress." });
    const context = shortLine("At a July 7, 2026 forum, said prices are too high."); equal(context.short, "Said prices are too high");
  });
  test("winners and result headlines stay hidden until the one flag is turned on", () => {
    equal(winners.display, true); equal(RESULTS_VISIBLE, true); const first = winners.winners[0]; assert.ok(first); equal(isWinner(first.raceId, first.name), true); equal(winnerName(first.raceId), first.name); equal(isWinner(first.raceId, first.name, { visible: false }), false);
    equal(winnerName(first.raceId, { visible: false }), null); equal(hidesHeadline("Barr wins Senate seat"), false); equal(hidesHeadline("Barr wins Senate seat", { visible: false }), true); const news = [{ title: "Candidates meet in Lexington forum" }, { title: "McGrath concedes" }]; deepEqual(visibleNews(news), news);
    deepEqual(visibleNews(news, { visible: false }), [{ title: "Candidates meet in Lexington forum" }]); equal(winners.winners.every((row) => !("votes" in row) && !("margin" in row) && !("percent" in row)), true);
  });
  test("money splits receipts into four labeled parts, in a fixed order, without color", () => {
    deepEqual( FUNDING_PARTS.map((part) => part.label), ["Individuals", "PACs and other committees", "Self-funding", "Other (transfers, loans, refunds)"] );
    const row = breakdownFromTotals({ candidateId: "H0XX00000", committeeId: "C00000000", name: "Test Committee", cycle: 2026, retrievedAt: "2026-11-01T00:00:00Z", totals: { receipts: 1000, individual_contributions: 600, other_political_committee_contributions: 150, political_party_committee_contributions: 50, candidate_contribution: 25, loans_made_by_candidate: 75, disbursements: 400, last_cash_on_hand_end_period: 600, coverage_start_date: "2025-01-01T00:00:00", coverage_end_date: "2026-09-30T00:00:00", }, });
    equal(row.status, "ok"); deepEqual([row.individuals, row.committees, row.self, row.other], [600, 200, 100, 100]); equal(row.coverageEnd, "2026-09-30"); deepEqual(fundingSegments(row).map((segment) => segment.key), ["individuals", "committees", "self", "other"]);
    const empty = breakdownFromTotals({ candidateId: "H0XX00001", committeeId: "C00000001", name: "None", cycle: 2026, retrievedAt: "2026-11-01T00:00:00Z", totals: null }); equal(empty.status, "no-data"); deepEqual(fundingSegments(empty), []);
    for (const snapshot of fundingRows()) match(snapshot.sourceUrl, /^https:\/\/www\.fec\.gov\/data\/committee\/C\d+\//);
  });
  test("outside links open in a new tab with noopener and spoken new-tab text", () => {
    (globalThis as { React?: typeof React }).React = React; const html = renderToStaticMarkup(ExtLink({ href: "https://www.fec.gov/", children: "FEC" })); match(html, /target="_blank"/); match(html, /rel="noopener noreferrer"/); match(html, /<span class="sr"> \(opens in new tab\)<\/span>/);
  });
  test("state maps come from states.ts with every county assigned to its districts", () => {
    const state = stateConfig(); const map = stateMap(state.code); equal(map.counties.length, 120); equal(map.districts.length, 6); const numbers = new Set(map.districts.map((district) => district.number));
    for (const county of map.counties) { assert.ok(county.districts.length >= 1, county.name); assert.ok(county.districts.every((district) => numbers.has(district)), county.name); }
    assert.ok(map.counties.filter((county) => county.districts.length > 1).length > 0); deepEqual(countyNamed("Fayette")?.districts, [6]); equal(countyNamed("Nowhere"), null);
  });
  test("every candidate card has a one-line summary from records, never invented", () => {
    const people = allPeople(); equal(people.length, 25); for (const person of people) { if (person.oneLine == null) continue; assert.ok(person.oneLine.length < 140, person.name); match(person.oneLine, /\.$/, person.name); }
    equal(allRaces().length, 7);
  });
  test("Ask answers from the site's records and declines to pick a candidate", () => {
    const running = answerQuestion("Who is running for Senate?"); equal(running.found, true); assert.ok(running.sources.length > 0); assert.ok(running.sources.every((source) => source.url.startsWith("https://"))); const advice = answerQuestion("Who should I vote for?");
    assert.doesNotMatch(advice.lead.join(" "), /you should vote for/i); const none = answerQuestion("What is the capital of France?"); equal(none.found, false);
  });
  test("compare cuts never split a subject from its main verb", () => {
    const stored = "Says bringing down the cost of living, especially fuel prices, is a Senate priority."; equal(shortLine(stored).short, "Says bringing down the cost of living, especially fuel prices, is a Senate priority");
    const longer = "Says bringing down the cost of living, especially fuel prices and grocery bills, is a Senate priority for him this year."; match(shortLine(longer).short, /is a Senate priority/);
    const relative = shortLine("Says the farm bill, which lapsed last fall, should be passed before any new spending is approved by Congress this year."); match(relative.short, /should be passed$/);
    const trailing = shortLine("Says her first priority is lowering costs, including support for small business and manufacturing, and protecting Medicare for every senior."); equal(trailing.short, "Says her first priority is lowering costs");
  });
  test("Ask prefers full names, asks which candidate for a shared surname, and puts specific topics first", () => {
    const peter = allPeople().find((person) => person.name === "Peter Harmon Williams"); assert.ok(peter); const full = answerQuestion("How much has Peter Harmon Williams raised?"); equal(full.bars, undefined); match(full.lead[0], /^Peter Harmon Williams /); const shared = answerQuestion("How much has Williams raised?");
    equal(shared.found, false); match(shared.lead[0], /2 candidates are named Williams/); equal(shared.next.length, 2); const health = answerQuestion("Where does Booker stand on health care costs?"); match(health.lead[0], /on health care/i); const cost = answerQuestion("Where does Booker stand on the cost of living?");
    match(cost.lead[0], /on cost of living/i);
  });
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
test("only sourced stances count, and missing candidates are not enough info", () => {
  const issueIds = new Set(stanceIssues().map((issue) => issue.id)); deepEqual(stanceIssues().map((issue) => issue.id), ["cost", "health", "data", "immigration", "debt"]);
  const covered = ["S6KY00286", "S6KY00385", "S6KY00377", "H6KY01110", "H6KY01169", "H8KY02031", "H6KY02068", "H2KY03206", "H6KY03223", "H6KY04171", "H6KY04189", "H0KY05015", "H6KY05152", "H6KY05202", "H2KY05136", "H6KY06192", "H6KY06184", "H6KY06234", "H6KY06242", "H6KY06283"];
  for (const id of covered) { const rows = stancesFor(id); assert.ok(rows.length > 0 && rows.length <= 4, id); assert.ok(rows.every((row) => row.sourceUrl.startsWith("https://") && /^\d{4}-\d{2}-\d{2}$/.test(row.sourceDate) && issueIds.has(row.issueId)), id); }
  for (const id of ["sos-ky-2026-murphy", "H8KY02106", "H6KY04205", "sos-ky-2026-peter-williams", "H2KY05185"]) { equal(stancesFor(id).length, 0, id); equal(matchScore(id, ["health"]).enough, false); }
  equal(stancesFor("S6KY00385").some((row) => /socialist/i.test(row.text)), false); equal(stancesFor("H2KY04121").length, 0); for (const id of ["S6KY00286", "H6KY01110", "H8KY02031", "H2KY03206", "H0KY05015"]) { equal(existsSync(`public${portraitFor(id)?.src}`), true, id); }
  equal(portraitFor("H6KY01169")?.license, "CC0"); match(portraitFor("H6KY01169")?.sourceUrl ?? "", /^https:\/\/commons\.wikimedia\.org\//); equal(portraitFor("H6KY02068")?.credit, "Photo: campaign website"); equal(portraitFor("S6KY00377"), null); match(portraitFor("S6KY00385")?.sourceUrl ?? "", /^https:\/\/commons\.wikimedia\.org\//);
  equal(profileFor("H6KY01169").website?.url, "https://williamsforky.com"); equal(linkLabel(profileFor("H6KY01110").website!), "Official site"); equal(profileFor("H8KY02106").votes.length, 0); equal(profileFor("H6KY01110").votes[0]?.vote, "Yea"); equal(profileFor("H6KY06184").website, null);
});
test("Kentucky profile records cite verified results and a common House roll-call list", () => {
  const barr = profileFor("S6KY00286"); const booker = profileFor("S6KY00385"); const primary = booker.results.find((result) => result.year === 2020 && result.election === "Primary"); equal(primary?.outcome, "Lost"); equal(primary?.votes, 231888); equal(primary?.totalVotes, 544062);
  assert.ok(careerTimeline(booker).some((row) => row.startYear === 2020 && row.text.startsWith("Lost"))); assert.ok(barr.education.some((row) => row.sourceUrl.startsWith("https://barr.house.gov/"))); assert.ok(barr.social.some((row) => row.kind === "office")); assert.ok(barr.social.some((row) => row.kind === "campaign"));
  equal(barr.votes.length, 10); deepEqual([...new Set(barr.votes.map((vote) => vote.date.slice(0, 4)))], ["2026", "2025"]); for (const id of ["H6KY01110", "H8KY02031", "H2KY03206", "H0KY05015"]) { deepEqual(profileFor(id).votes.map((vote) => vote.sourceUrl), barr.votes.map((vote) => vote.sourceUrl)); }
  assert.ok(barr.votes.every((vote) => vote.title && vote.sourceDate && /\/roll\d+\.xml$/.test(vote.sourceUrl)));
});
test("statewide portraits have reusable files, thumbnails and source credits", () => {
  for (const person of kyStatewide().officers) {
    assert.ok(person.photo?.sourceUrl.startsWith("https://commons.wikimedia.org/"), person.name); assert.ok(person.photo?.credit && person.photo.license, person.name); assert.ok(existsSync(`public${person.photo?.src}`), person.name); assert.ok(existsSync(`public/photos/ky/sm/${person.id}.webp`), person.name);
  }
});
test("Kentucky results stay closed until 6 p.m. Central", () => {
  equal(kentuckyPollsClosed(new Date("2026-11-03T22:59:00Z")), false); equal(kentuckyPollsClosed(new Date("2026-11-03T23:30:00Z")), false); equal(kentuckyPollsClosed(new Date("2026-11-04T00:00:00Z")), true); equal(kentuckyEasternPollsClosed(new Date("2026-11-03T22:59:00Z")), false);
  equal(kentuckyResultsPhase(new Date("2026-11-03T23:28:00Z")), "partial"); equal(kentuckyResultsPhase(new Date("2026-11-04T00:00:00Z")), "closed");
});
