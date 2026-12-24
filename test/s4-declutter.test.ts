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

async function page(load: () => Promise<unknown>, params: object = {}, search: object = {}): Promise<string> {
  const { default: Page } = (await load()) as PageModule;
  const out = await html(await Page({ params: Promise.resolve(params), searchParams: Promise.resolve(search) }));
  return out.replace(/<!--.*?-->/g, "");
}

const source = (file: string) => readFileSync("src/" + file, "utf8");
const count = (out: string, part: string) => out.split(part).length - 1;
const racePage = (raceId: string) => page(() => import("../src/app/races/[raceId]/page"), { raceId });
const holdersPage = () => page(() => import("../src/app/officeholders/page"));
const senate = "2026-senate-KY";
const house = "2026-house-KY-06";
const css = source("app/globals.css");
const views = [
  "app/races/[raceId]/RaceViews.tsx",
  "app/races/[raceId]/compare/Comparison.tsx",
  "app/officeholders/Officeholders.tsx",
];
const changed = ["app/globals.css", ...views];
const commentPatterns = [
  new RegExp("/" + "\\*"),
  new RegExp("eslint" + "-disable"),
  new RegExp("@ts" + "-ignore"),
  new RegExp("(^|[^:])/" + "/\\s", "m"),
];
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

test("each issue is a titled block with two candidate cells", async () => {
  for (const raceId of [senate, house]) {
    const out = await racePage(raceId);
    const rows = count(out, 'class="issue-row"');
    if (raceId === senate) ok(rows > 1);
    equal(count(out, 'class="issue-title"'), rows);
    equal(count(out, 'class="issue-cell"'), rows * 2);
  }
});

test("issue rows have dividers, title bars and columns", () => {
  match(css, /\.issue-row \+ \.issue-row \{[^}]*border-top: 2px solid var\(--line-2\)/);
  match(css, /\.issue-title \{[^}]*background: var\(--ctl\)/);
  match(css, /\.issue-title \{[^}]*inset 3px 0 var\(--accent\)/);
  match(css, /\.issue-cell \+ \.issue-cell \{[^}]*border-top: 1px solid var\(--line\)/);
  match(css, /\.issue-cell \+ \.issue-cell \{[^}]*border-left: 1px solid var\(--line-2\)/);
  match(css, /\.crow \+ \.crow \{[^}]*border-top: 1px solid var\(--line-2\)/);
});

test("compare rows are divided and keep funding links", async () => {
  const link = (await racePage(senate)).match(/\/compare\?a=([^&"]+)&amp;b=([^"]+)"/);
  ok(link);
  const out = await page(() => import("../src/app/races/[raceId]/compare/page"), { raceId: senate }, { a: link[1], b: link[2] });
  ok(count(out, 'gap-5 py-5 crow"') > 1);
  match(out, /See who funds Barr/);
  doesNotMatch(out, /Report an error/);
});

test("race page has one full-statement link and no placeholder", async () => {
  const out = await racePage(senate);
  const issues = out.indexOf(' id="h-issues"');
  ok(issues >= 0);
  doesNotMatch(out.slice(0, issues), /\/compare\?/);
  equal(count(out, "Read the full statements side by side"), 1);
  doesNotMatch(out, /Compare Barr and Booker/);
  doesNotMatch(out, /Coming next|Their latest posts/);
});

test("race page footer row keeps only useful actions", async () => {
  const out = await racePage(senate);
  const start = out.indexOf('class="frame-b frame-acts"');
  const end = out.indexOf("Sources and method", start);
  ok(start >= 0 && end > start);
  const actions = out.slice(start, end);
  match(actions, /Follow race/);
  match(out, /All Kentucky races/);
  match(out, /Keep exploring/);
  doesNotMatch(actions, /href="\/sources"/);
  equal(count(out, "Follow race"), count(actions, "Follow race"));
  doesNotMatch(out, /Report an error/);
});

test("removed controls leave no source references", async () => {
  for (const file of views) doesNotMatch(source(file), /NextNote|ReportButton/);
  doesNotMatch(await holdersPage(), /Report an error/);
});

test("decluttered pages have no election-results copy", async () => {
  for (const out of [await racePage(senate), await racePage(house), await holdersPage()]) {
    for (const pattern of banned) doesNotMatch(out, pattern);
  }
});

test("decluttered files have no blobs or gold", () => {
  for (const file of changed) {
    doesNotMatch(source(file), radial);
    doesNotMatch(source(file), gold);
  }
});

test("decluttered files and this test have no comments", () => {
  const self = readFileSync("test/s4-declutter.test.ts", "utf8");
  for (const text of [...changed.map(source), self]) {
    for (const pattern of commentPatterns) doesNotMatch(text, pattern);
  }
});
