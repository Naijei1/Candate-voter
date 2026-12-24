import { doesNotMatch, equal, match } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { FederalRaceView } from "../src/app/races/[raceId]/FederalRace";
import { FilerCard } from "../src/components/tv/FilerCard";
import { SourceText } from "../src/components/tv/SourceText";
import { campaignReceipts } from "../src/lib/nationalFinance";
import { shortMoney, stateConfig, type FederalStateConfig } from "../src/lib/model";
import { memberForRace, type CongressMember } from "../src/lib/officials";
import type { FederalRace } from "../src/lib/view";

Object.assign(globalThis, { React });

const afterElection = new Date("2026-12-24T17:00:00Z");
const beforeElection = new Date("2026-11-02T17:00:00Z");
const electionDay = new Date("2026-11-03T17:00:00Z");
const swornIn = new Date("2027-01-03T18:00:00Z");

function federal(code: "NY" | "GA" | "VT"): FederalStateConfig {
  const state = stateConfig(code);
  if (state.guide !== "federal") throw new Error(code);
  return state;
}

function race(partial: Partial<FederalRace> & Pick<FederalRace, "raceId" | "office" | "title">): FederalRace {
  return { district: null, candidates: [], sourceUrl: "https://www.fec.gov/data/", empty: true, ...partial };
}

const stehlar = { id: "H6NY25224", name: "Erik Stehlar", party: "Unaffiliated", writeIn: false, fecUrl: "https://www.fec.gov/data/candidate/H6NY25224/", photo: null };
const independent = { id: "H6NY25999", name: "Pat Independent", party: "Independent", writeIn: false, fecUrl: null, photo: null };
const solomon = { id: "S6NY00999", name: "Gavin Solomon", party: "Write-in", writeIn: true, fecUrl: null, photo: null };
const morelleFiler = { id: "H8NY25105", name: "Joseph D. Morelle", party: "Democratic", writeIn: false, fecUrl: "https://www.fec.gov/data/candidate/H8NY25105/", photo: null };

function ny25(candidates: FederalRace["candidates"] = [stehlar]): FederalRace {
  return race({ raceId: "2026-house-NY-25", office: "house", district: "25", title: "U.S. House District 25, New York", candidates, empty: candidates.length === 0 });
}

function view(found: FederalRace | "missing", holders: CongressMember[], now = afterElection, raceId = found === "missing" ? "2026-house-NY-25" : found.raceId, state = federal("NY")): string {
  return renderToStaticMarkup(h(FederalRaceView, { raceId, state, found, holders, now }));
}

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

test("SourceText prints the host and never renders an anchor", () => {
  const out = renderToStaticMarkup(h(SourceText, { href: "https://www.fec.gov/data/", children: "Federal Election Commission" }));
  match(out, /Federal Election Commission/);
  match(out, /fec\.gov/);
  doesNotMatch(out, /<a\b/);
});

test("campaignReceipts matches FEC ids and omits a missing total", () => {
  equal(campaignReceipts(["H8NY25105"], { state: "NY", office: "H", cycle: 2026 }), 2482487.77);
  equal(campaignReceipts(["H6NY25224"], { state: "NY", office: "H", cycle: 2026 }), null);
  equal(campaignReceipts(["H8NY25105"], { state: "NY", office: "S", cycle: 2026 }), null);
});

test("NY-25 shows one heading, Morelle facts, Stehlar ask link and no self-link", () => {
  const holders = memberForRace("2026-house-NY-25", afterElection);
  equal(holders[0]?.name, "Joseph D. Morelle");
  const out = view(ny25(), holders);
  equal([...out.matchAll(/<h1\b/g)].length, 1);
  match(out, /<h1\b[^>]*>U\.S\. House District 25, New York<\/h1>/);
  doesNotMatch(out, /href="\/races\/2026-house-NY-25"/);
  match(out, /Joseph D\. Morelle/);
  match(out, /Democratic/);
  match(out, /District 25/);
  match(out, /Term ends /);
  match(out, /Committees and subcommittees/);
  match(out, /Raised for 2026: \$2\.5 million/);
  match(out, /width="120"/);
  match(out, /height="150"/);
  match(out, /New York in Congress/);
  match(out, /href="\/states\/ny#delegation"/);
  const css = readFileSync("src/app/globals.css", "utf8");
  const link = (html: string, text: string) =>
    (html.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) ?? []).find(a => a.replace(/<[^>]*>/g, "").trim() === text) ?? "";
  const congress = link(out, "New York in Congress");
  match(congress, /class="act act--fit mt-3"/);
  match(congress, /href="\/states\/ny#delegation"/);
  const ask = link(out, "Ask about Erik Stehlar");
  match(ask, /class="act filer-act"/);
  match(ask, /href="\/ask\?state=NY/);
  match(ask, /rel="nofollow"/);
  doesNotMatch(congress + ask, /text-link/);
  match(css, /\.act\{[^}]*min-height:44px/);
  match(out, /Erik Stehlar/);
  match(out, /Unaffiliated/);
  doesNotMatch(out, /Other party/);
  match(out, /Ask about Erik Stehlar/);
  doesNotMatch(out, /How much has Joseph D\. Morelle raised/);
  match(out, /\/ask\?state=NY/);
  match(out, /rel="nofollow"/);
  match(out, /Joseph D\. Morelle, the current officeholder, has no Form 2 filing in our records/);
  match(out, /FEC candidate totals show \$2\.5 million raised for 2026/);
  doesNotMatch(out, /ran for/);
  match(out, /1 filing in our records/);
  match(out, /District 24/);
  match(out, /District 26/);
  match(out, /Keep exploring/);
  match(out, /New York overview/);
  match(out, /All New York races/);
  match(out, /Campaign money/);
  match(out, /Compare candidates/);
  match(out, /id="ask-race"/);
  match(out, /Ask about this race/);
  match(out, /Photo credits/);
  match(out, /href="\/sources#credits"/);
  match(out, /Sources:/);
  match(out, /FEC candidate totals/);
  match(out, /fec\.gov/);
  doesNotMatch(out, /Where to vote/);
  doesNotMatch(out, /href="https?:\/\//);
  doesNotMatch(out, /target="_blank"/);
  doesNotMatch(out, /fec\.gov\/data\/candidate/);
  doesNotMatch(out, /Held now by/);
});

test("lede and ballot wording switch after election day in New York", () => {
  const holders = memberForRace("2026-house-NY-25", afterElection);
  const before = view(ny25(), holders, beforeElection);
  match(before, /General election: Nov 3, 2026/);
  match(before, /A filing does not mean a person is on the ballot/);
  doesNotMatch(before, /The general election was/);
  const day = view(ny25(), holders, electionDay);
  match(day, /General election: Nov 3, 2026/);
  const after = view(ny25(), holders, afterElection);
  match(after, /The general election was Nov 3, 2026/);
  match(after, /A filing does not mean a person was on the ballot/);
  doesNotMatch(after, /Won|re-elected|member-elect|vote total/i);
});

test("missing officeholder and the January 3 gap use record copy", () => {
  const none = view(ny25(), [], afterElection);
  match(none, /No current officeholder for this seat in our records/);
  doesNotMatch(none, /vacant/i);
  const gap = view(ny25(), [], swornIn);
  match(gap, /The 120th Congress has convened. We are updating our record for this seat/);
});

test("no filers and a load failure keep the rest of the page", () => {
  const holders = memberForRace("2026-house-NY-25", afterElection);
  const empty = view(ny25([]), holders);
  match(empty, /No FEC Form 2 filings for this seat in our records/);
  match(empty, /0 filings in our records/);
  const missing = view("missing", holders);
  match(missing, /The FEC filing records for this race did not load. Try again shortly/);
  doesNotMatch(missing, /filings in our records/);
  doesNotMatch(missing, /may be incomplete/);
  match(missing, /Joseph D\. Morelle/);
  match(missing, /Keep exploring/);
});

test("officeholder in the filer list gets a badge and no incomplete note", () => {
  const holders = memberForRace("2026-house-NY-25", afterElection);
  const out = view(ny25([morelleFiler, stehlar]), holders);
  match(out, /Current officeholder/);
  match(out, /2 filings in our records/);
  doesNotMatch(out, /may be incomplete/);
  match(out, /Ask about Joseph D\. Morelle/);
});

test("matched filer money appears and missing money is omitted", () => {
  const holders = memberForRace("2026-house-NY-25", afterElection);
  const withMoney = view(ny25([morelleFiler]), holders);
  match(withMoney, new RegExp(`Raised for 2026: ${shortMoney(2482487.77).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  const noMoney = view(ny25([stehlar]), holders);
  const card = noMoney.slice(noMoney.indexOf("Erik Stehlar"), noMoney.indexOf("Ask about Erik Stehlar"));
  doesNotMatch(card, /Raised for 2026/);
  doesNotMatch(noMoney, /\$0/);
});

test("Senate, two senators and at-large races use the planned labels", () => {
  const georgia = federal("GA");
  const senateHolders = memberForRace("2026-senate-GA", afterElection);
  equal(senateHolders.length, 1);
  const senate = view(race({ raceId: "2026-senate-GA", office: "senate", title: "U.S. Senate, Georgia" }), senateHolders, afterElection, "2026-senate-GA", georgia);
  match(senate, /U\.S\. Senator/);
  match(senate, /Jon Ossoff/);
  doesNotMatch(senate, /Nearby districts/);
  doesNotMatch(senate, /Previous District/);
  const vermont = federal("VT");
  const twoHolders = memberForRace("2026-senate-VT", afterElection);
  equal(twoHolders.length, 2);
  const two = view(race({ raceId: "2026-senate-VT", office: "senate", title: "U.S. Senate, Vermont" }), twoHolders, afterElection, "2026-senate-VT", vermont);
  match(two, /Current U\.S\. Senators/);
  match(two, /We could not match this race to one seat/);
  match(two, /class="grid gap-4"/);
  match(two, /dm-feature-body/);
  doesNotMatch(two, /has no Form 2 filing in our records/);
  doesNotMatch(two, /may be incomplete/);
  const vt = federal("VT");
  const atLarge = view(race({ raceId: "2026-house-VT-00", office: "house", district: "00", title: "U.S. House at-large, Vermont" }), memberForRace("2026-house-VT-00", afterElection), afterElection, "2026-house-VT-00", vt);
  match(atLarge, /U\.S\. House at-large, Vermont/);
  match(atLarge, /At-large seat/);
  doesNotMatch(atLarge, /Nearby districts/);
});

test("Unaffiliated and Independent filer cards keep the recorded party label", () => {
  const unaffiliated = renderToStaticMarkup(h("ul", null, h(FilerCard, { person: stehlar, state: "NY", title: "U.S. House District 25, New York", raised: null, officeholder: false })));
  match(unaffiliated, /Unaffiliated/);
  doesNotMatch(unaffiliated, /Other party/);
  match(unaffiliated, /class="act filer-act"/);
  match(readFileSync("src/app/globals.css", "utf8"), /\.act\{[^}]*min-height:44px/);
  const independentCard = renderToStaticMarkup(h("ul", null, h(FilerCard, { person: independent, state: "NY", title: "U.S. House District 25, New York", raised: null, officeholder: false })));
  match(independentCard, /Independent/);
  doesNotMatch(independentCard, /Other party/);
});

test("Write-in filer cards show Write-in once", () => {
  const out = renderToStaticMarkup(h("ul", null, h(FilerCard, { person: solomon, state: "NY", title: "U.S. Senate, New York", raised: null, officeholder: false })));
  match(out, /Gavin Solomon/);
  equal([...out.matchAll(/Write-in/g)].length, 1);
  doesNotMatch(out, /Write-in \| Write-in/);
  doesNotMatch(out, /Other party/);
});

test("two senators do not show the incomplete officeholder note", () => {
  const vermont = federal("VT");
  const twoHolders = memberForRace("2026-senate-VT", afterElection);
  equal(twoHolders.length, 2);
  const other = { id: "S6VT00999", name: "Other Filer", party: "Democratic", writeIn: false, fecUrl: null, photo: null };
  const out = view(race({ raceId: "2026-senate-VT", office: "senate", title: "U.S. Senate, Vermont", candidates: [other], empty: false }), twoHolders, afterElection, "2026-senate-VT", vermont);
  match(out, /Current U\.S\. Senators/);
  match(out, /Other Filer/);
  doesNotMatch(out, /has no Form 2 filing in our records/);
  doesNotMatch(out, /may be incomplete/);
});

test("the live NY-25 route has one heading and no outbound anchors", async () => {
  const { default: Page } = await import("../src/app/races/[raceId]/page");
  const out = await html(h(Page, { params: Promise.resolve({ raceId: "2026-house-NY-25" }) }));
  equal([...out.matchAll(/<h1\b/g)].length, 1);
  match(out, /U\.S\. House District 25, New York/);
  match(out, /Joseph D\. Morelle/);
  doesNotMatch(out, /Where to vote/);
  doesNotMatch(out, /href="https?:\/\//);
  doesNotMatch(out, /href="\/races\/2026-house-NY-25"/);
});
