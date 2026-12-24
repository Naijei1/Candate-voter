import { doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { StatePick } from "../src/components/tv/StateExplorer";

Object.assign(globalThis, { React });

type PageProps = { params: Promise<object>; searchParams: Promise<object> };
type PageModule = { default: (props: PageProps) => ReactNode | Promise<ReactNode> };

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>, params: object = {}): Promise<string> {
  const { default: Page } = (await load()) as PageModule;
  return html(await Page({ params: Promise.resolve(params), searchParams: Promise.resolve({}) }));
}

const plain = (out: string) => out.replace(/<!--.*?-->/g, "");
const crumbs = (out: string) => out.match(/<nav class="crumbs"[^]*?<\/nav>/)?.[0] ?? "";
const source = (file: string) => readFileSync("src/" + file, "utf8");
const pages: Array<[string, () => Promise<unknown>, object?]> = [
  ["/races", () => import("../src/app/races/page")],
  ["/races/2026-senate-KY", () => import("../src/app/races/[raceId]/page"), { raceId: "2026-senate-KY" }],
  ["/candidates", () => import("../src/app/candidates/page")],
  ["/candidates/S6KY00286", () => import("../src/app/candidates/[candidateId]/page"), { candidateId: "S6KY00286" }],
  ["/officeholders", () => import("../src/app/officeholders/page")],
];
const changed = [
  "app/globals.css",
  "app/races/page.tsx",
  "app/races/[raceId]/RaceViews.tsx",
  "app/candidates/[candidateId]/CandidateProfile.tsx",
  "app/officeholders/Officeholders.tsx",
  "components/tv/StateExplorer.tsx",
  "components/tv/client/StateSelect.tsx",
  "components/tv/client/MoneyFilter.tsx",
];
const headings = ["Races to Watch", "U.S. Senate", "Candidates", "Andy Barr", "Officeholders"];
const blockComment = new RegExp("/" + "\\*");
const jsxComment = new RegExp("\\{" + "/\\*");
const lintOff = new RegExp("eslint" + "-disable");
const typeOff = new RegExp("@ts" + "-ignore");
const lineComment = new RegExp("(^|[^:])//\\s", "m");
const radial = new RegExp("radial" + "-gradient");
const gold = new RegExp("go" + "ld|#d4af37|#ffd700|#c9a227", "i");
const banned: RegExp[] = [
  /class="won"/,
  />Won</,
  /· Won/,
  />\s*Winners?\s*</,
  /\bWinners?:/,
  /class="[^"]*\bwinner/,
  /\bdeclared\s+(?:the\s+)?winners?\b/i,
  /\bthe\s+winner\s+is\b/i,
  /\b(?:election|primary|race|general|senate|house|projected|certified|democrat(?:ic)?|republican|gop|kentucky|ky-\d+)\s+winners?\b/i,
  /\b2026\s+winners?\b(?!\s+of\s+(?:the\s+)?Congressional App Challenge)/i,
  /\bwinners?\s+(?:of|in)\s+[^.!?\n]{0,40}\b(?:election|primary|race|general|senate|house|district)\b/i,
  /Election over/,
  /It is over\./,
  /See official results/,
  /lost the primary/,
  /did not run again/,
  /ran for Senate/,
  /ran again/,
  /Who won/,
  /Who ran in/,
  /Elected in/,
  /General election certified/,
  /general election was/,
  /members-elect/i,
  /Incoming Congress/,
  /Certified results/,
];

test("All five pages render with their heading and no native select", async () => {
  for (const [index, [, load, params]] of pages.entries()) {
    const out = await page(load, params);
    match(out, /<h1\b[^>]*>/);
    match(plain(out), new RegExp(headings[index].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    match(out, new RegExp("<h1\\b[^>]*>[^<]*" + headings[index].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    doesNotMatch(out, /<select/);
  }
});

test("/races has a breadcrumb and a combobox state form", async () => {
  const out = await page(pages[0][1]);
  match(crumbs(out), /href="\/"/);
  match(crumbs(out), /aria-current="page">Races to Watch/);
  match(out, /id="state-pick-races"[^>]*role="combobox"/);
});

test("StatePick keeps its GET contract on /races and /officeholders", async () => {
  const races = await page(pages[0][1]);
  const holders = await page(pages[4][1]);
  for (const [out, to] of [[races, "races"], [holders, "delegation"]] as const) {
    match(out, /<form[^>]*action="[^"]*\/states\/go"/);
    match(out, /<form[^>]*method="get"/);
    match(out, /type="submit"[^>]*>Open state/);
    match(out, new RegExp('<input(?=[^>]*name="to")(?=[^>]*value="' + to + '")[^>]*>'));
    match(out, /<input(?=[^>]*type="hidden")(?=[^>]*name="state")(?=[^>]*value="")[^>]*>/);
    match(out, /Choose a state/);
  }
});

test("StatePick honors current", () => {
  const out = renderToStaticMarkup(h(StatePick, { to: "news", current: "KY" }));
  match(out, /<input(?=[^>]*type="hidden")(?=[^>]*name="state")(?=[^>]*value="KY")[^>]*>/);
  match(out, /id="state-pick-news"/);
  match(out, /class="sm-val">Kentucky</);
});

test("The race money sort is a combobox", async () => {
  const out = await page(pages[1][1], pages[1][2]);
  match(out, /Sort candidates for U\.S\. Senate/);
  match(out, /class="pick-w"/);
  match(out, /role="combobox"/);
  match(out, /Default order/);
  match(out, /Most raised/);
  match(out, /Name \(A–Z\)/);
});

test("Race page polish", async () => {
  const out = await page(pages[1][1], pages[1][2]);
  match(out, /class="h2h grid/);
  match(out, /class="ui-badge">House vote</);
  match(plain(out), />Vote: (Yes|No)/);
  match(out, /my-4 items-start/);
  doesNotMatch(out, /· Vote:/);
});

test("Kentucky race pages drop contact buttons and Where to vote", async () => {
  const out = await page(pages[1][1], pages[1][2]);
  doesNotMatch(out, /id="h-contact"/);
  doesNotMatch(out, /Contact &amp; social/);
  doesNotMatch(out, /Where to vote/);
  match(out, /Keep exploring/);
  match(out, /Kentucky overview/);
  match(out, /All Kentucky races/);
  match(out, /href="\/states\/ky#races"/);
});

test("/candidates keeps its contract", async () => {
  const out = await page(pages[2][1]);
  match(out, /Pick a state to see who filed with the FEC/);
  match(out, /href="\/states\/ky#races"/);
  match(out, /Federal Election Commission/);
});

test("Candidate breadcrumb and jump nav", async () => {
  const out = await page(pages[3][1], pages[3][2]);
  match(crumbs(out), /href="\/candidates"/);
  match(crumbs(out), /href="\/races\/2026-senate-KY"/);
  doesNotMatch(crumbs(out), /My races/);
  match(out, /class="jump flex items-center gap-3 md:flex-wrap/);
});

test("A single source group uses both columns", async () => {
  const out = await page(pages[3][1], pages[3][2]);
  match(out, /grid gap-x-8 gap-y-6 md:grid-cols-2/);
});

test("/officeholders uses neutral term copy", async () => {
  const holders = plain(await page(pages[4][1]));
  match(holders, /Governors/);
  match(holders, /id="state-pick-delegation"/);
  doesNotMatch(holders, /Kentucky officeholders/);
});

test("/states/ky uses neutral term copy", async () => {
  const kentucky = plain(await page(() => import("../src/app/states/[state]/page"), { state: "ky" }));
  match(kentucky, /Four-year term\. Next election in November 2027\./);
  match(kentucky, /Term ends January 2027\./);
  match(kentucky, /2026 race: /);
  doesNotMatch(kentucky, /\bElected\s/);
  doesNotMatch(kentucky, /Did not run/);
});

test("termLine formats without losing term facts", async () => {
  const { termLine } = await import("../src/app/officeholders/Officeholders");
  equal(termLine("Elected Nov 7, 2023 for four years. Next election in November 2027."), "Four-year term. Next election in November 2027.");
  equal(termLine("Term ends January 2027. Did not run in 2026."), "Term ends January 2027.");
  equal(termLine("Term ends January 2029."), "Term ends January 2029.");
});

test("SelectMenu is wired in source", () => {
  match(source("components/tv/client/StateSelect.tsx"), /<SelectMenu/);
  match(source("components/tv/client/MoneyFilter.tsx"), /<SelectMenu/);
  match(source("components/tv/StateExplorer.tsx"), /<StateSelect/);
  for (const file of ["components/tv/client/StateSelect.tsx", "components/tv/client/MoneyFilter.tsx", "components/tv/StateExplorer.tsx"]) {
    doesNotMatch(source(file), /<Select\s/);
  }
});

test("CSS rules are present", () => {
  const css = source("app/globals.css");
  ok(css.includes(".h2h>*+*{padding-top:24px"));
  ok(css.includes(".pline>span+span::before{content:none}"));
});

test("No election-results copy", async () => {
  for (const [, load, params] of pages) {
    const out = await page(load, params);
    for (const pattern of banned) doesNotMatch(out, pattern);
  }
});

test("No blobs or gold", async () => {
  for (const file of changed) {
    const text = source(file);
    doesNotMatch(text, radial);
    doesNotMatch(text, gold);
  }
  for (const [, load, params] of pages) doesNotMatch(await page(load, params), radial);
});

test("No comments", () => {
  const self = readFileSync("test/races-section4.test.ts", "utf8");
  for (const file of [...changed.map(source), self]) {
    doesNotMatch(file, blockComment);
    doesNotMatch(file, jsxComment);
    doesNotMatch(file, lintOff);
    doesNotMatch(file, typeOff);
    doesNotMatch(file, lineComment);
  }
});
