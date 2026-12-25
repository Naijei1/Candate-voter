import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { AskChat } from "../src/components/chat";
import { AskRaceButton, AskStarters } from "../src/components/tv/AskLinks";
import { FilerCard, askAboutHref } from "../src/components/tv/FilerCard";
import { FederalRaceView } from "../src/app/races/[raceId]/FederalRace";
import { askQuestionToken } from "../src/lib/askContext";
import { RACE_SESSION_KEY, SESSION_KEY, readSession, saveSession, settleRestored, type History } from "../src/lib/chat-hooks";
import { askHistoryKey } from "../src/lib/client";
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

function memoryStorage(seed: Record<string, string> = {}) {
  const data = { ...seed };
  return {
    data,
    getItem(key: string) { return Object.hasOwn(data, key) ? data[key] : null; },
    setItem(key: string, value: string) { data[key] = value; },
  };
}

test("AskDock stays off /ask and keeps the planned button and full-page hrefs", () => {
  const dock = readFileSync("src/components/tv/client/AskDock.tsx", "utf8");
  const layout = readFileSync("src/components/layout.tsx", "utf8");
  match(layout, /<AskDock national=\{nationalQuestions\(\)\} \/>/);
  match(dock, /if \(path === "\/ask"\) return null/);
  match(dock, /aria-label="AI chat"/);
  match(dock, /aria-haspopup="dialog"/);
  match(dock, /aria-expanded=\{open\}/);
  match(dock, /aria-controls="ask-drawer"/);
  match(dock, /Open full page/);
  match(dock, /askHref\(context\)/);
  doesNotMatch(dock, /askHref\(context, question\)/);
  match(dock, /a\[data-ask\]/);
  doesNotMatch(dock, /from "@\/components\/ui".*Sheet/);
  const ask = readFileSync("src/app/ask/page.tsx", "utf8");
  doesNotMatch(ask, /Browse all states/);
  doesNotMatch(ask, /PageShell/);
  match(ask, /AI Tool/);
});

test("race pages drop the aside and keep the ask launcher", async () => {
  const state = stateConfig("NY");
  if (state.guide !== "federal") throw new Error("NY");
  const federal = renderToStaticMarkup(h(FederalRaceView, {
    raceId: "2026-house-NY-01",
    state: state as FederalStateConfig,
    found: { raceId: "2026-house-NY-01", office: "house", district: "01", title: "U.S. House District 1, New York", candidates: [], sourceUrl: "https://www.fec.gov/data/", empty: true },
    holders: memberForRace("2026-house-NY-01", new Date("2026-12-24T17:00:00Z")),
    now: new Date("2026-12-24T17:00:00Z"),
  }));
  match(federal, /id="ask-race"/);
  match(federal, /Ask about this race/);
  match(federal, /href="\/ask\?race=2026-house-NY-01"/);
  match(federal, /data-ask=""/);
  doesNotMatch(federal, /<aside/);
  doesNotMatch(federal, /aria-label="Ask THE VOTE"/);
  const { default: RacePage } = await import("../src/app/races/[raceId]/page");
  const ky = await html(await RacePage({ params: Promise.resolve({ raceId: "2026-senate-KY" }) }));
  match(ky, /id="ask-race"/);
  match(ky, /data-ask-prompts=/);
  doesNotMatch(ky, /<aside/);
  doesNotMatch(ky, /aria-label="Ask THE VOTE"/);
  const button = renderToStaticMarkup(h(AskRaceButton, { raceId: "2026-senate-KY", prompts: ["How do these candidates differ?"] }));
  match(button, /id="ask-race"/);
  match(button, /data-ask-prompts=/);
});

test("filer ask links keep the ask href and mark the launcher", () => {
  const href = askAboutHref("NY", "Erik Stehlar", "U.S. House District 25, New York");
  const card = renderToStaticMarkup(h("ul", null, h(FilerCard, {
    person: { id: "H6NY25224", name: "Erik Stehlar", party: "Unaffiliated", writeIn: false, fecUrl: null, photo: null },
    state: "NY",
    title: "U.S. House District 25, New York",
    raised: null,
    officeholder: false,
  })));
  match(card, /href="\/ask\?state=NY&amp;q=Who\+is\+Erik\+Stehlar/);
  match(card, /Ask about Erik Stehlar/);
  equal(href.startsWith("/ask?state=NY"), true);
  match(card, /data-ask=""/);
  const home = renderToStaticMarkup(h(AskStarters, { prompts: ["Who are Ohio's U.S. Senators?"] }));
  match(home, /data-ask=""/);
  match(home, /href="\/ask\?q=Who%20are%20Ohio/);
  match(home, /<ul class="ask-rows">/);
  match(home, /<li>/);
  doesNotMatch(home, /role="listitem"/);
  match(home, /<a /);
});

test("race and general chat slots restore only a matching binding", () => {
  const store = memoryStorage();
  const general: History = { turns: [{ id: "u1", role: "user", text: "Who are Ohio's U.S. Senators?" }, { id: "a1", role: "assistant", status: "done", markdown: "Ohio has two senators.", sources: [], mode: "factual" }], draft: "", bindingKey: askHistoryKey({ state: "OH" }), historyScope: "open" };
  const race: History = { turns: [{ id: "u2", role: "user", text: "Who holds this seat now?" }, { id: "a2", role: "assistant", status: "done", markdown: "The current holder is listed.", sources: [], mode: "factual" }], draft: "", bindingKey: askHistoryKey({ state: "NY", raceId: "2026-house-NY-01" }), historyScope: "house" };
  saveSession(general, SESSION_KEY, store);
  saveSession(race, RACE_SESSION_KEY, store);
  const savedGeneral = readSession(SESSION_KEY, store);
  const savedRace = readSession(RACE_SESSION_KEY, store);
  equal(savedGeneral?.turns[0] && "text" in savedGeneral.turns[0] ? savedGeneral.turns[0].text : "", "Who are Ohio's U.S. Senators?");
  equal(savedRace?.turns[0] && "text" in savedRace.turns[0] ? savedRace.turns[0].text : "", "Who holds this seat now?");
  equal(savedGeneral?.bindingKey, general.bindingKey);
  equal(savedRace?.bindingKey, race.bindingKey);
  equal(readSession(SESSION_KEY, store)?.bindingKey === race.bindingKey, false);
  const orphan = settleRestored({ ...general, turns: [{ id: "u3", role: "user", text: "Who is California's governor?" }] });
  equal(orphan.draft, "Who is California's governor?");
  equal(orphan.turns.length, 0);
});

test("a repeated question with a new questionId is handled again", () => {
  equal(askQuestionToken("Who holds this seat now?", 1), "1:Who holds this seat now?");
  ok(askQuestionToken("Who holds this seat now?", 1) !== askQuestionToken("Who holds this seat now?", 2));
  const chat = readFileSync("src/components/chat.tsx", "utf8");
  match(chat, /askQuestionToken\(question, questionId\)/);
  const page = renderToStaticMarkup(h(AskChat, { prompts: ["Who holds this seat now?"], variant: "panel", raceId: "2026-house-NY-01", state: "NY" }));
  match(page, /class="chat chat--panel"/);
});

test("drawer CSS covers keyboard hiding, safe area, docking and reduced motion", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  match(css, /html\[data-keyboard=open\] \.ask-fab\{display:none\}/);
  match(css, /\.ask-fab\{position:fixed;right:calc\(20px \+ env\(safe-area-inset-right\)\);bottom:20px;/);
  match(css, /\.ask-fab\{right:calc\(16px \+ env\(safe-area-inset-right\)\);bottom:calc\(76px \+ env\(safe-area-inset-bottom\)\)\}/);
  match(css, /@media\(min-width:1280px\)/);
  match(css, /html\[data-ask=open\] :is\(main,\.foot\)\{margin-right:380px\}/);
  match(css, /\.ask-drawer\{top:var\(--hdr-h\);height:calc\(100dvh - var\(--hdr-h\)\);z-index:39\}/);
  match(css, /@media\(prefers-reduced-motion:reduce\)\{\.ask-drawer\{transition:none\}/);
  match(css, /\.ask-row\{[^}]*min-height:52px/);
  match(css, /main:has\(\.chat--page\)\+\.foot\{margin-top:0\}/);
  deepEqual(css.includes(".composer"), false);
});
