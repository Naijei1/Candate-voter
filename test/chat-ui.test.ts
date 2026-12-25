import { doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { AskChat } from "../src/components/chat";
import { senateContests, StateMap } from "../src/components/tv/NationalRaces";
import { FederalRaceView } from "../src/app/races/[raceId]/FederalRace";
import { kentuckyComparisons } from "../src/lib/view";
import { memberForRace } from "../src/lib/officials";
import { stateConfig, type FederalStateConfig } from "../src/lib/model";

Object.assign(globalThis, { React });

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>): Promise<string> {
  const { default: Page } = (await load()) as { default: (props: { params: Promise<object>; searchParams: Promise<object> }) => ReactNode | Promise<ReactNode> };
  return html(await Page({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
}

test("empty AskChat shows Try asking before the composer and keeps every prompt", () => {
  const prompts = ["Who holds this seat now?", "Who filed to run for this seat?", "A very long starter prompt that must stay fully visible even when the race panel is only about three hundred forty four pixels wide"];
  const out = renderToStaticMarkup(h(AskChat, { prompts, savedPlace: null }));
  match(out, /Try asking/);
  ok(out.indexOf("Try asking") < out.indexOf('aria-label="Ask THE VOTE"'));
  for (const prompt of prompts) match(out, new RegExp(prompt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  match(out, /class="ask-form min-w-0"/);
  match(out, /aria-label="Ask"/);
  match(out, /class="chat chat--page"/);
  doesNotMatch(out, /composer/);
});

test("race pages use AskRaceButton and the drawer names the race", () => {
  const button = readFileSync("src/components/tv/AskLinks.tsx", "utf8");
  match(button, /id="ask-race"/);
  match(button, /Ask about this race/);
  match(button, /\/ask\?race=/);
  const dock = readFileSync("src/components/tv/client/AskDock.tsx", "utf8");
  match(dock, /\{context\.label\}/);
  match(dock, /Open full page/);
  const race = readFileSync("src/app/races/[raceId]/FederalRace.tsx", "utf8");
  match(race, /AskRaceButton/);
  doesNotMatch(race, /<aside/);
  doesNotMatch(race, /AskChat/);
});

test("compare matchup cards keep all seven Kentucky hrefs", async () => {
  const rows = kentuckyComparisons();
  equal(rows.length, 7);
  const out = await page(() => import("../src/app/compare/page"));
  const matches = out.match(/<ul class="matches"[\s\S]*?<\/ul>/)?.[0] ?? "";
  match(matches, /class="match"/);
  doesNotMatch(matches, /text-link/);
  for (const row of rows) match(matches, new RegExp(`class="match"[^>]*href="${row.href}"|href="${row.href}"[^>]*class="match"`));
  match(out, /Compare/);
  match(out, /Races to Watch/);
  match(out, /Ask the AI Tool how they differ/);
});

test("Senate map has contest links and 15 disabled states", () => {
  const out = renderToStaticMarkup(h(StateMap, { id: "state-pick-senate", label: "Senate races", to: ["senate"] }));
  const races = senateContests();
  equal(races.length, 35);
  for (const race of races) match(out, new RegExp(`href="/races/${race.raceId}"`));
  equal((out.match(/aria-disabled="true"/g) ?? []).length, 15);
  match(out, /aria-label="New York, No U\.S\. Senate race in 2026"/);
  doesNotMatch(out, /href="\/races\/2026-senate-NY"/);
});

test("NY-01 district stepper uses matching action buttons", () => {
  const state = stateConfig("NY");
  if (state.guide !== "federal") throw new Error("NY");
  const out = renderToStaticMarkup(h(FederalRaceView, {
    raceId: "2026-house-NY-01",
    state: state as FederalStateConfig,
    found: { raceId: "2026-house-NY-01", office: "house", district: "01", title: "U.S. House District 1, New York", candidates: [], sourceUrl: "https://www.fec.gov/data/", empty: true },
    holders: memberForRace("2026-house-NY-01", new Date("2026-12-24T17:00:00Z")),
    now: new Date("2026-12-24T17:00:00Z"),
  }));
  match(out, /Next District 2/);
  match(out, /class="act act--next"[^>]*>[\s\S]*Next District 2/);
});
