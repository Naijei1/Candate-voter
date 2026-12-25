import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { FederalRaceView } from "../src/app/races/[raceId]/FederalRace";
import { FederalRaceRow, FederalRaces } from "../src/components/tv/RaceCard";
import { StateMap } from "../src/components/tv/NationalRaces";
import { middleware } from "../src/middleware";
import { fecName } from "../src/lib/fecName";
import { expectedRaceById, shortMoney, stateConfig, type FederalStateConfig } from "../src/lib/model";
import { campaignDisplayName, campaignReceipts, nationalTop } from "../src/lib/nationalFinance";
import { memberForRace, type CongressMember } from "../src/lib/officials";
import { executeChatTool } from "../src/lib/chat";
import { MemoryVoterRepository } from "../src/lib/store";
import { federalRecordsFor, kentuckyComparisons, type FederalRace } from "../src/lib/view";

Object.assign(globalThis, { React });

const afterElection = new Date("2026-12-24T17:00:00Z");

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>, params: object = {}): Promise<string> {
  const { default: Page } = (await load()) as { default: (props: { params: Promise<object>; searchParams: Promise<object> }) => ReactNode | Promise<ReactNode> };
  return html(await Page({ params: Promise.resolve(params), searchParams: Promise.resolve({}) }));
}

function federal(code: "NY" | "CA" | "OH" | "FL"): FederalStateConfig {
  const state = stateConfig(code);
  if (state.guide !== "federal") throw new Error(code);
  return state;
}

function race(partial: Partial<FederalRace> & Pick<FederalRace, "raceId" | "office" | "title">): FederalRace {
  return { district: null, candidates: [], sourceUrl: "https://www.fec.gov/data/", empty: true, ...partial };
}

async function missingPage(raceId: string): Promise<boolean> {
  try {
    await page(() => import("../src/app/races/[raceId]/page"), { raceId });
    return false;
  } catch (error) {
    return /404|NEXT_HTTP_ERROR_FALLBACK|NEXT_NOT_FOUND|notFound/i.test(String(error));
  }
}

test("2026 Senate eligibility hides New York and California and keeps Ohio and Florida", async () => {
  equal(expectedRaceById("2026-senate-NY"), null);
  equal(expectedRaceById("2026-senate-CA"), null);
  ok(expectedRaceById("2026-senate-OH"));
  ok(expectedRaceById("2026-senate-FL"));
  const repo = new MemoryVoterRepository();
  for (const [raceId, state] of [["2026-senate-NY", "NY"], ["2026-senate-CA", "CA"], ["2026-senate-OH", "OH"], ["2026-senate-FL", "FL"]] as const) {
    await repo.upsertRace({ raceId, office: "senate", cycle: 2026, state, district: null, title: `U.S. Senate, ${state}`, jurisdiction: state, sourceUrl: "https://www.fec.gov/data/", updatedAt: "2026-10-26T00:00:00.000Z" });
  }
  for (const code of ["NY", "CA"] as const) {
    const records = await federalRecordsFor(stateConfig(code), { repository: repo });
    equal(records.status, "ok");
    if (records.status !== "ok") return;
    equal(records.races.some((row) => row.raceId === `2026-senate-${code}`), false);
    const ny = await page(() => import("../src/app/states/[state]/page"), { state: code.toLowerCase() });
    doesNotMatch(ny, new RegExp(`/races/2026-senate-${code}`));
  }
  for (const code of ["OH", "FL"] as const) {
    const records = await federalRecordsFor(stateConfig(code), { repository: repo });
    equal(records.status, "ok");
    if (records.status !== "ok") return;
    equal(records.races.some((row) => row.raceId === `2026-senate-${code}`), true);
  }
  equal(await missingPage("2026-senate-NY"), true);
  equal(await missingPage("2026-senate-CA"), true);
  const ohio = await page(() => import("../src/app/races/[raceId]/page"), { raceId: "2026-senate-OH" });
  match(ohio, /U\.S\. Senate, Ohio/);
  const florida = await page(() => import("../src/app/races/[raceId]/page"), { raceId: "2026-senate-FL" });
  match(florida, /U\.S\. Senate, Florida/);
});

test("current-cycle list_races drops stray New York Senate rows", async () => {
  const repo = new MemoryVoterRepository();
  await repo.upsertRace({ raceId: "2026-senate-NY", office: "senate", cycle: 2026, state: "NY", district: null, title: "U.S. Senate, New York", jurisdiction: "New York", sourceUrl: "https://www.fec.gov/data/", updatedAt: "2026-10-26T00:00:00.000Z" });
  const listed = await executeChatTool("list_races", { state: "NY", cycle: 2026, office: "senate" }, { now: afterElection, repo, env: {}, root: "https://voter.example" });
  ok(listed.ok);
  doesNotMatch(JSON.stringify(listed), /2026-senate-NY/);
});

test("officeholder notes stay honest with and without FEC totals", () => {
  const holders = memberForRace("2026-house-NY-25", afterElection);
  equal(holders[0]?.name, "Joseph D. Morelle");
  const stehlar = { id: "H6NY25224", name: "Erik Stehlar", party: "Unaffiliated", writeIn: false, fecUrl: null, photo: null };
  const found = race({ raceId: "2026-house-NY-25", office: "house", district: "25", title: "U.S. House District 25, New York", candidates: [stehlar], empty: false });
  const withMoney = renderToStaticMarkup(h(FederalRaceView, { raceId: found.raceId, state: federal("NY"), found, holders, now: afterElection }));
  match(withMoney, /Joseph D\. Morelle, the current officeholder, has no Form 2 filing in our records\. FEC candidate totals show \$2\.5 million raised for 2026\./);
  doesNotMatch(withMoney, /Morelle ran|he ran|she ran|they ran/i);
  const silent: CongressMember = { ...holders[0]!, fecIds: [] };
  const withoutMoney = renderToStaticMarkup(h(FederalRaceView, { raceId: found.raceId, state: federal("NY"), found, holders: [silent], now: afterElection }));
  match(withoutMoney, /Joseph D\. Morelle, the current officeholder, has no Form 2 filing in our records\. This list may not include everyone who ran\./);
  doesNotMatch(withoutMoney, /FEC candidate totals show/);
  equal(campaignReceipts(["H8NY25105"], { state: "NY", office: "H", cycle: 2026 }), 2482487.77);
  equal(shortMoney(2482487.77), "$2.5 million");
});

test("state race rows show one Write-in, one filing line and the officeholder", () => {
  const writeIn = race({
    raceId: "2026-house-NY-25",
    office: "house",
    district: "25",
    title: "U.S. House District 25, New York",
    empty: false,
    candidates: [{ id: "S6NY00999", name: "Gavin Solomon", party: "Write-in", writeIn: true, fecUrl: null, photo: null }],
  });
  const row = renderToStaticMarkup(h("ul", null, h(FederalRaceRow, { race: writeIn })));
  equal([...row.matchAll(/Write-in/gi)].length, 1);
  doesNotMatch(row, /Write-in · write-in/i);
  match(row, /Current officeholder: Joseph D\. Morelle/);
  const empty = renderToStaticMarkup(h("ul", null, h(FederalRaceRow, { race: race({ raceId: "2026-house-NY-25", office: "house", district: "25", title: "U.S. House District 25, New York" }) })));
  match(empty, /No Form 2 filing in our records/);
  const section = renderToStaticMarkup(h(FederalRaces, { records: { status: "ok", races: [writeIn], refreshedAt: null }, stateName: "New York", cycle: 2026 }));
  equal([...section.matchAll(/People who filed FEC Form 2\. A filing does not mean a person was on the ballot\./g)].length, 1);
  doesNotMatch(section, /These people filed FEC Form 2/);
});

test("compare lists valid Kentucky side-by-side links", async () => {
  const rows = kentuckyComparisons();
  ok(rows.length >= 1);
  equal(rows[0]?.label, "U.S. Senate · Andy Barr and Charles Booker");
  for (const row of rows) {
    match(row.href, /^\/races\/2026-(?:senate-KY|house-KY-\d{2})\/compare$/);
  }
  const out = await page(() => import("../src/app/compare/page"));
  match(out, /Kentucky candidates, side by side/);
  match(out, /href="\/races\/2026-senate-KY\/compare"/);
  match(out, /U\.S\. Senate/);
  match(out, /Andy Barr and Charles Booker/);
  match(out, /id="state-pick-compare"/);
  match(out, /All races/);
  match(out, /U\.S\. Senate/);
  doesNotMatch(out, /href="\/races\/2026-senate-NY\/compare"/);
  const hrefs = [...out.matchAll(/href="(\/races\/[^"]+\/compare)"/g)].map((row) => row[1]);
  deepEqual(hrefs, rows.map((row) => row.href));
});

test("state pickers render the map with 50 unique links and no combobox", () => {
  const out = renderToStaticMarkup(h(StateMap, { id: "state-pick-races", label: "Races by state", to: ["races", "senate"] }));
  const hrefs = [...out.matchAll(/<a\b[^>]*\bhref="(\/states\/[a-z]{2}#races)"/g)].map((row) => row[1]);
  equal(new Set(hrefs).size, 50);
  doesNotMatch(out, /role="combobox"/);
  doesNotMatch(out, /<form/);
  doesNotMatch(out, /type="submit"/);
  match(out, /All races/);
  match(out, /U\.S\. Senate/);
  match(out, /Choose a state to view races/);
});

test("blank state picker requests redirect to the states hub", async () => {
  const blank = await middleware(new NextRequest("https://example.org/states/go?to=races"));
  equal(blank.status, 308);
  equal(new URL(blank.headers.get("location") ?? "", "https://example.org").pathname, "/states");
  const invalid = await middleware(new NextRequest("https://example.org/states/go?state=ZZ&to=races"));
  equal(new URL(invalid.headers.get("location") ?? "", "https://example.org").pathname, "/states");
  const races = await middleware(new NextRequest("https://example.org/states/go?state=TX&to=races"));
  equal(new URL(races.headers.get("location") ?? "", "https://example.org").pathname, "/states/tx");
  equal(new URL(races.headers.get("location") ?? "", "https://example.org").hash, "#races");
  const news = await middleware(new NextRequest("https://example.org/states/go?state=OH&to=news"));
  equal(new URL(news.headers.get("location") ?? "", "https://example.org").pathname, "/states/oh");
  equal(new URL(news.headers.get("location") ?? "", "https://example.org").hash, "#news");
  const local = await middleware(new NextRequest("https://example.org/states/go?state=KY&to=local"));
  const localUrl = new URL(local.headers.get("location") ?? "", "https://example.org");
  equal(localUrl.pathname, "/states/ky");
  equal(localUrl.searchParams.get("view"), "local");
  equal(localUrl.hash, "#local");
});

test("fecName writes human order for hyphen, nickname, suffix and particles", () => {
  equal(fecName("OCASIO-CORTEZ, ALEXANDRIA"), "Alexandria Ocasio-Cortez");
  equal(fecName("VINDMAN, YEVGENY 'EUGENE'"), "Yevgeny 'Eugene' Vindman");
  equal(fecName("SMITH, JOHN JR."), "John Smith Jr.");
  equal(fecName("VAN HOLLEN, CHRIS"), "Chris Van Hollen");
  equal(fecName("DE LA CRUZ, MARIA"), "Maria De la Cruz");
  equal(campaignDisplayName({ candidateId: "H8NY15148", name: "OCASIO-CORTEZ, ALEXANDRIA" }), "Alexandria Ocasio-Cortez");
  equal(nationalTop("house").some((row) => campaignDisplayName(row) === "Alexandria Ocasio-Cortez"), true);
});

test("finance pages show human names and keep donor amounts beside the name", async () => {
  const finance = await page(() => import("../src/app/finance/page"));
  match(finance, /Alexandria Ocasio-Cortez/);
  doesNotMatch(finance, /Ocasio-cortez, Alexandria/);
  doesNotMatch(finance, /Ocasio-Cortez, Alexandria/);
  const committee = await page(() => import("../src/app/finance/committees/[committeeId]/page"), { committeeId: "C00467571" });
  match(committee, /grid-cols-\[minmax\(0,1fr\)_auto\]/);
  match(committee, /whitespace-nowrap/);
  const amounts = [...committee.matchAll(/<li class="grid grid-cols-\[minmax\(0,1fr\)_auto\][^"]*"[^>]*>[\s\S]*?<b class="num tabular-nums whitespace-nowrap">(\$[\d,]+)<\/b>/g)];
  ok(amounts.length > 0);
  match(committee, /\$5,000/);
});

test("Kentucky race pages name Kentucky in the title", async () => {
  const racePage = await page(() => import("../src/app/races/[raceId]/page"), { raceId: "2026-senate-KY" });
  match(racePage, /<h1\b[^>]*>U\.S\. Senate, Kentucky<\/h1>/);
  const compare = await page(() => import("../src/app/races/[raceId]/compare/page"), { raceId: "2026-senate-KY" });
  match(compare, /U\.S\. Senate, Kentucky/);
});
