import { doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { DelegationList } from "../src/components/tv/Delegation";
import { seatMatches } from "../src/lib/delegation-filter";
import { CONGRESS_SOURCE, delegationFor, type CongressMember, type Delegation } from "../src/lib/officials";

Object.assign(globalThis, { React });

type PageProps = { params: Promise<object> };
type PageModule = { default: (props: PageProps) => ReactNode | Promise<ReactNode> };

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>, params: object): Promise<string> {
  const { default: Page } = (await load()) as PageModule;
  return html(await Page({ params: Promise.resolve(params) }));
}

const asOf = new Date(CONGRESS_SOURCE.retrievedAt);
const count = (out: string, part: string) => out.split(part).length - 1;
const source = (file: string) => readFileSync(file, "utf8");

function nyDelegation(): Delegation {
  return delegationFor("NY", asOf);
}

test("/states/ny frames governor, district lines and where to vote", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "ny" });
  match(out, /class="frame st-facts/);
  equal(count(out, 'id="governor"'), 1);
  match(out, /National Governors Association/);
  match(out, /Lines for the 2026 elections, U\.S\. Census Bureau/);
  match(out, /<dt>Where to vote<\/dt>/);
  match(out, /New York official election website/);
  match(out, /elections\.ny\.gov/);
  doesNotMatch(out, /href="https:\/\/www\.elections\.ny\.gov\/?"/);
  match(out, /Lines for the 2026 elections, U\.S\. Census Bureau/);
  match(out, /census\.gov/);
  doesNotMatch(out, /href="https?:/);
  doesNotMatch(out, /target="_blank"/);
});

test("NY groups senators before representatives in framed cards", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "ny" });
  const delegation = nyDelegation();
  const senatorsAt = out.indexOf("U.S. Senators");
  const representativesAt = out.indexOf("U.S. Representatives");
  ok(senatorsAt >= 0 && representativesAt > senatorsAt);
  equal(count(out, 'class="frame dm"'), delegation.senators.length + delegation.representatives.length + delegation.vacantDistricts.length);
});

test("NY includes the name and district filter with every seat visible", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "ny" });
  match(out, /Find by name or district/);
  doesNotMatch(out, /<li hidden/);
});

test("WY has no filter and labels the at-large seat", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "wy" });
  doesNotMatch(out, /Find by name or district/);
  match(out, /At-large seat/);
});

test("a vacant district sits in numeric order", async () => {
  const base = nyDelegation();
  const moved = base.representatives.find((member) => member.district === 3);
  ok(moved);
  const delegation: Delegation = {
    ...base,
    representatives: base.representatives.filter((member) => member.district !== 3),
    vacantDistricts: [...base.vacantDistricts, "03"],
  };
  const out = await html(h(DelegationList, { delegation, stateName: "New York" }));
  const two = out.indexOf("District 2");
  const three = out.indexOf(">District 3<");
  const four = out.indexOf("District 4");
  ok(two >= 0 && three > two && four > three);
  match(out.slice(three, four), /No current member in our records/);
});

test("a member with no links or committees omits those blocks", async () => {
  const member: CongressMember = {
    name: "Test Person",
    bioguide: "Z999999",
    state: "NY",
    office: "house",
    district: 1,
    senateClass: null,
    party: "Democratic",
    termStart: "2025-01-03",
    termEnd: "2027-01-03",
    url: null,
    fecIds: [],
    social: {},
  };
  const out = await html(h(DelegationList, { delegation: { state: "NY", senators: [], representatives: [member], vacantDistricts: [], openSenateSeats: [1, 3] }, stateName: "New York" }));
  doesNotMatch(out, /dm-links/);
  doesNotMatch(out, /dm-roles/);
  doesNotMatch(out, /<details/);
});

test("seatMatches treats district numbers, names and empty queries as specified", () => {
  equal(seatMatches("Pat Example District 10", 10, "1"), false);
  equal(seatMatches("Pat Example District 1", 1, "1"), true);
  equal(seatMatches("Pat Example District 12", 12, "district 12"), true);
  equal(seatMatches("Nydia Velázquez District 7", 7, "velazquez"), true);
  equal(seatMatches("Pat Example District 10", 10, ""), true);
  equal(seatMatches("Pat Example District 10", 10, "   "), true);
});

test("NY keeps the two Congress source lines inside the framed footer", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "ny" });
  const start = out.indexOf('class="frame dm-src"');
  ok(start >= 0);
  const footer = out.slice(start, out.indexOf("</section>", start));
  match(footer, new RegExp(CONGRESS_SOURCE.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  doesNotMatch(footer, /Social media: official accounts listed in/);
  match(footer, /Committees:/);
  doesNotMatch(out, /Official website/);
  doesNotMatch(out, /Official social media accounts for /);
});

test("/officeholders stays national without delegation cards", async () => {
  const { default: Page } = await import("../src/app/officeholders/page");
  const out = await html(h(Page));
  match(out, /Governors/);
  match(out, /id="state-pick-delegation"/);
  equal(new Set(out.match(/href="\/states\/[a-z]{2}#delegation"/g) ?? []).size, 50);
  doesNotMatch(out, /Kentucky officeholders/);
  doesNotMatch(out, /dm-/);
});

function memberCard(out: string, name: string): string {
  const start = out.indexOf(`class="dm-name">${name}`);
  ok(start >= 0, name);
  const next = out.indexOf('class="frame dm"', start + 1);
  return out.slice(start, next < 0 ? undefined : next);
}

test("/states/ky keeps committee disclosures and drops social labels", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "ky" });
  match(out, /Committees and subcommittees/);
  doesNotMatch(out, /Official social media accounts for /);
  doesNotMatch(out, /Official website/);
  match(out, /id="delegation"/);
  match(out, /2026 race: /);
  match(out, /<img[^>]+src="\/photos\/ky\//);
});

test("/states/ky shows 2026 race links only for members on the ballot", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "ky" });
  doesNotMatch(memberCard(out, "Rand Paul"), /2026 race:/);
  doesNotMatch(memberCard(out, "Mitch McConnell"), /2026 race:/);
  match(memberCard(out, "James Comer"), /2026 race:/);
});

test("delegation CSS keeps natural card height and drops the old grid", () => {
  const css = source("src/app/globals.css");
  match(css, /\.dm-grid\s*\{[^}]*align-items:\s*start/);
  doesNotMatch(css, /\.dlg/);
});

test("DelegationFilter does not import officials data", () => {
  doesNotMatch(source("src/components/tv/client/DelegationFilter.tsx"), /lib\/officials|from ["']@\/lib\/officials["']/);
});
