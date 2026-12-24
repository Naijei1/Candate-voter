import { doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import test from "node:test";
import React, { type ReactNode } from "react";
import { renderToPipeableStream } from "react-dom/server";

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

const read = (path: string) => readFileSync(path, "utf8");
const source = (file: string) => read("src/" + file);
const profile = source("app/candidates/[candidateId]/CandidateProfile.tsx");
const css = source("app/globals.css");
const race = source("app/races/[raceId]/RaceViews.tsx");
const money = source("components/tv/money.tsx");
const report = source("components/tv/client/Report.tsx");
const congress = source("components/tv/Congress.tsx");
const sources = source("app/sources/Sources.tsx");
const changed = [
  "app/globals.css",
  "app/races/[raceId]/RaceViews.tsx",
  "app/candidates/[candidateId]/CandidateProfile.tsx",
  "components/tv/money.tsx",
];
const pages: Array<[string, () => Promise<unknown>, object?]> = [
  ["/candidates/S6KY00286", () => import("../src/app/candidates/[candidateId]/page"), { candidateId: "S6KY00286" }],
  ["/candidates/S6KY00377", () => import("../src/app/candidates/[candidateId]/page"), { candidateId: "S6KY00377" }],
  ["/candidates/S6KY00385", () => import("../src/app/candidates/[candidateId]/page"), { candidateId: "S6KY00385" }],
  ["/candidates/sos-ky-2026-murphy", () => import("../src/app/candidates/[candidateId]/page"), { candidateId: "sos-ky-2026-murphy" }],
  ["/races/2026-senate-KY", () => import("../src/app/races/[raceId]/page"), { raceId: "2026-senate-KY" }],
  ["/races/2026-house-KY-06", () => import("../src/app/races/[raceId]/page"), { raceId: "2026-house-KY-06" }],
  ["/sources", () => import("../src/app/sources/page")],
];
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

test("frames the candidate page", () => {
  match(profile, /wrap page-root detail-page/);
  match(profile, /className="frame prof mt-6"/);
  match(profile, /className="prof-acts"/);
  match(profile, /<span>No photo<\/span>/);
  match(profile, /className="pph-none"/);
  match(profile, /href="\/sources#credits">Photo credits<\/TextLink>/);
  match(profile, /className="frame-btn"/);
});

test("preserves navigation and grid contracts", () => {
  match(profile, /className="jump flex items-center gap-3 md:flex-wrap/);
  match(profile, /grid gap-x-8 gap-y-6 md:grid-cols-2/);
  match(profile, /jump-bar/);
  for (const id of ["facts", "own", "money", "updates"]) {
    match(profile, new RegExp(`"#${id}"`));
    match(profile, new RegExp(`id="${id}"`));
  }
});

test("frames the race page", () => {
  match(race, /detail-page/);
  match(race, /log-rows/);
  match(race, /frame-acts/);
  match(race, /ExploreLinks/);
  doesNotMatch(race, /<ol className="ml-2/);
  match(race, /className="h2h grid/);
  match(race, /my-4 items-start/);
  match(money, /cells md:grid-cols-2/);
  match(money, /className="srcd"/);
});

test("defines each primitive", () => {
  for (const name of ["frame", "frame-b", "frame-f", "cells", "jump-bar", "frame-btn", "log-rows"]) {
    match(css, new RegExp(`\\.${name}[^{}]*\\{`));
  }
  doesNotMatch(css, /\.frame:hover/);
  match(css, /\.jump-bar > a\s*\{[^}]*min-height: 44px/);
  match(css, /prefers-reduced-motion: reduce/);
});

test("keeps shared contracts unchanged", () => {
  doesNotMatch(report, /frame-btn/);
  doesNotMatch(congress, /srcd/);
  doesNotMatch(sources, /jump-bar/);
  match(sources, /className="jump flex gap-3 flex-wrap mt-10 p-3 rounded-card"/);
});

test("candidate with a photo keeps the credit footer", async () => {
  const out = await page(pages[0][1], pages[0][2]);
  match(out, /class="frame prof mt-6"/);
  match(out, /href="\/sources#credits">Photo credits<\/a>/);
  match(out, /Portrait of Andy Barr/);
  match(out, /href="#updates"/);
  match(out, /id="updates"/);
});

test("candidate without a photo shows initials and no credit footer", async () => {
  const out = await page(pages[1][1], pages[1][2]);
  match(out, /class="pph-none"/);
  match(out, /class="pph-ini"/);
  match(out, />No photo</);
  doesNotMatch(out, /href="\/sources#credits">Photo credits<\/a>/);
  doesNotMatch(out, /Portrait of Christopher Campbell/);
});

test("candidate without news has no updates jump", async () => {
  const out = await page(pages[2][1], pages[2][2]);
  doesNotMatch(out, /href="#updates"/);
  doesNotMatch(out, /id="updates"/);
  match(out, /href="#facts"/);
});

test("candidate with no statements shows the empty message once", async () => {
  const out = await page(pages[3][1], pages[3][2]);
  equal(out.split("No sourced statements in our records.").length - 1, 1);
});

test("every jump href resolves to one rendered id", async () => {
  const out = await page(pages[0][1], pages[0][2]);
  const nav = out.match(/<nav class="jump flex items-center gap-3 md:flex-wrap[^"]*jump-bar"[^]*?<\/nav>/)?.[0] ?? "";
  ok(nav);
  const hrefs = [...nav.matchAll(/href="#([^"]+)"/g)].map((row) => row[1]);
  ok(hrefs.length >= 3);
  for (const id of hrefs) equal(out.split(`id="${id}"`).length - 1, 1);
});

test("race page frames money, timeline and footer actions", async () => {
  const out = await page(pages[4][1], pages[4][2]);
  match(out, /class="min-w-0 detail-page"/);
  match(out, /class="h2h grid/);
  match(out, /class="frame-f muted"/);
  match(out, /Read the full statements side by side/);
  match(out, /class="log-rows"/);
  match(out, /class="frame-b frame-acts"/);
  match(out, /Keep exploring/);
  match(out, /All Kentucky races/);
  match(out, /Sources and method/);
  doesNotMatch(out, /<ol class="ml-2/);
});

test("house race page keeps the same framing", async () => {
  const out = await page(pages[5][1], pages[5][2]);
  match(out, /detail-page/);
  match(out, /log-rows/);
  match(out, /frame-acts/);
});

test("sources jump nav stays unframed", async () => {
  const out = await page(pages[6][1]);
  match(out, /class="jump flex gap-3 flex-wrap mt-10 p-3 rounded-card"/);
  doesNotMatch(out, /jump-bar/);
});

test("finance outside groups stay unframed while the race Money tab is framed", async () => {
  const finance = await page(() => import("../src/app/states/[state]/page"), { state: "ky" });
  const financeStart = finance.indexOf(">Outside groups<");
  ok(financeStart >= 0);
  const financeBlock = finance.slice(financeStart, finance.indexOf("</section>", financeStart));
  match(financeBlock, /Groups that spent on their own, not money the campaigns received/);
  doesNotMatch(financeBlock, /\bframe\b/);
  doesNotMatch(financeBlock, /\bcells\b/);
  const raceOut = await page(pages[4][1], pages[4][2]);
  const raceStart = raceOut.indexOf(">Outside groups<");
  ok(raceStart >= 0);
  const raceBlock = raceOut.slice(raceStart, raceOut.indexOf("</section>", raceStart) >= 0 ? raceOut.indexOf("</section>", raceStart) : raceStart + 4000);
  match(raceBlock, /class="frame"/);
  match(raceBlock, /cells md:grid-cols-2/);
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
  const self = read("test/s4-framing.test.ts");
  for (const file of [...changed.map(source), self]) {
    doesNotMatch(file, blockComment);
    doesNotMatch(file, jsxComment);
    doesNotMatch(file, lintOff);
    doesNotMatch(file, typeOff);
    doesNotMatch(file, lineComment);
  }
});
