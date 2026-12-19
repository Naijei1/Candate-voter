import { styles } from "./helpers/styles";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import HistoryPage from "../src/app/history/page";
import { postChat, type ChatDeps } from "../src/lib/chat/pipeline";
import { CHAT_SYSTEM_PROMPT } from "../src/lib/chat/prompt";
import { CHAT_TOOL_SPECS, executeChatTool } from "../src/lib/chat/tools";
import type { ConverseFn, ConverseResponse } from "../src/lib/chat/types";
import { createRateLimiter } from "../src/lib/chat/rate-limit";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import {
  congresses,
  congressesInYear,
  congressStatus,
  nameMatches,
  ordinal,
  presidents,
  presidentsInYear,
  seatsLine,
  vicePresidents,
  vicePresidentsOf,
  HISTORY_RETRIEVED_AT,
} from "../src/lib/history/us-history";

const now = new Date("2026-12-09T12:00:00Z");
const ctx = { repo: new MemoryVoterRepository(), env: {}, now, root: "https://voter.example" };

function dayBefore(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

test("the history file has every president, vice president and Congress", () => {
  assert.equal(presidents().length, 47);
  assert.equal(vicePresidents().length, 50);
  assert.equal(congresses().length, 120);
  assert.deepEqual(presidents().map((p) => p.number), Array.from({ length: 47 }, (_, i) => i + 1));
  assert.deepEqual(vicePresidents().map((p) => p.number), Array.from({ length: 50 }, (_, i) => i + 1));
  assert.deepEqual(congresses().map((c) => c.number), Array.from({ length: 120 }, (_, i) => i + 1));
  assert.equal(new Set(presidents().map((p) => p.name)).size, 45, "Cleveland and Trump each appear twice");
  assert.equal(presidents().at(-1)?.end, null);
  assert.equal(vicePresidents().at(-1)?.end, null);
});

test("terms follow each other without overlap, and Congresses cover every day from 1789", () => {
  const all = presidents();
  for (let i = 1; i < all.length; i++) assert.equal(all[i].start, all[i - 1].end, `${all[i].name} follows ${all[i - 1].name}`);
  const vps = vicePresidents();
  for (let i = 1; i < vps.length; i++) assert.ok(vps[i].start >= (vps[i - 1].end as string), `${vps[i].name} starts after ${vps[i - 1].name}`);
  const rows = congresses();
  for (let i = 1; i < rows.length; i++) {
    const gap = rows[i].start === rows[i - 1].end || rows[i].start === new Date(Date.parse(`${rows[i - 1].end}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    assert.ok(gap, `Congress ${rows[i].number} starts right after ${rows[i - 1].number}`);
  }
  assert.equal(rows[0].start, "1789-03-04");
  assert.equal(rows[96].start, "1981-01-03");
  assert.equal(dayBefore("1935-01-04"), "1935-01-03");
});

test("seat counts add up and no value is made up", () => {
  for (const row of congresses()) {
    for (const [name, chamber] of [["Senate", row.senate], ["House", row.house]] as const) {
      const counted = chamber.seats.reduce((sum, seat) => sum + seat.count, 0) + chamber.other + (chamber.vacant ?? 0) + (chamber.undecided ?? 0);
      assert.ok(counted > 0 && counted <= chamber.total + 8, `${ordinal(row.number)} ${name} counts ${counted} vs ${chamber.total}`);
      assert.ok(chamber.seats.every((seat) => seat.party && Number.isInteger(seat.count) && seat.count >= 0));
      if (chamber.control) assert.ok(chamber.seats.some((seat) => seat.party === chamber.control) || chamber.otherDetail?.some((seat) => seat.party === chamber.control), `${row.number} ${name} control is a listed party`);
    }
    assert.ok(row.senate.control, `Senate control is set for ${row.number}`);
  }
  const senateTotals = congresses().map((c) => c.senate.total);
  assert.equal(senateTotals[0], 26);
  assert.equal(senateTotals[119], 100);
});

test("spot checks against public records", () => {
  const byName = (name: string) => presidents().filter((p) => p.name === name);
  assert.equal(presidents()[15].name, "Abraham Lincoln");
  assert.equal(presidents()[15].end, "1865-04-15");
  assert.deepEqual(vicePresidentsOf(presidents()[15]).map((vp) => vp.name), ["Hannibal Hamlin", "Andrew Johnson"]);
  assert.deepEqual(byName("Grover Cleveland").map((p) => p.number), [22, 24]);
  assert.deepEqual(byName("Donald Trump").map((p) => p.number), [45, 47]);
  assert.equal(vicePresidents().find((vp) => vp.name === "Dick Cheney")?.start, "2001-01-20");
  assert.equal(vicePresidents().find((vp) => vp.name === "Spiro Agnew")?.end, "1973-10-10");
  assert.equal(vicePresidents().find((vp) => vp.name === "Nelson Rockefeller")?.start, "1974-12-19");
  assert.equal(presidents().find((p) => p.name === "James A. Garfield")?.end, "1881-09-19");
  assert.equal(presidents().find((p) => p.name === "William Henry Harrison")?.end, "1841-04-04");

  const c = (n: number) => congresses()[n - 1];
  assert.equal(c(1).start, "1789-03-04");
  assert.equal(c(1).senate.control, "Pro-Administration");
  assert.equal(seatsLine(c(97).senate), "53 Republican, 46 Democratic, 1 other");
  assert.equal(c(97).senate.control, "Republican");
  assert.equal(c(97).house.control, "Democratic");
  assert.equal(c(103).senate.control, "Democratic");
  assert.equal(c(104).house.control, "Republican");
  assert.equal(c(119).senate.control, "Republican");
  assert.equal(c(118).house.control, "Republican");
  assert.equal(c(117).senate.basis, "listed");
  assert.match(c(117).senate.controlNote ?? "", /Harris/);
  assert.equal(c(107).senate.basis, "tie");
  assert.match(c(107).senate.controlNote ?? "", /Jeffords/);
  assert.equal(c(47).senate.basis, "tie");
  assert.equal(c(120).unofficial, true);
  assert.equal(congressStatus(c(119), now), "current");
  assert.equal(congressStatus(c(120), now), "incoming");
  assert.equal(congressStatus(c(118), now), "past");
  const afterSwearIn = new Date("2027-01-03T17:00:00Z");
  assert.equal(congressStatus(c(119), afterSwearIn), "past");
  assert.equal(congressStatus(c(120), afterSwearIn), "current");
  assert.equal(c(120).start, "2027-01-03");
  assert.equal(c(120).house.undecided, 3);
});

test("year and name helpers", () => {
  assert.deepEqual(presidentsInYear(1861).map((p) => p.name), ["James Buchanan", "Abraham Lincoln"]);
  assert.deepEqual(congressesInYear(1981).map((x) => x.number), [96, 97]);
  assert.deepEqual(congressesInYear(2027).map((x) => x.number), [119, 120]);
  assert.ok(nameMatches("Abraham Lincoln", "lincoln"));
  assert.ok(!nameMatches("Abraham Lincoln", "linc oln x"));
  assert.equal(ordinal(1), "1st");
  assert.equal(ordinal(22), "22nd");
  assert.equal(ordinal(103), "103rd");
  assert.equal(ordinal(111), "111th");
});

test("get_us_history answers who was vice president under Lincoln", async () => {
  const result = await executeChatTool("get_us_history", { kind: "vice_president", president: "Lincoln" }, ctx);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const names = (result.content.vicePresidents as Array<{ name: string }>).map((vp) => vp.name);
  assert.deepEqual(names, ["Hannibal Hamlin", "Andrew Johnson"]);
  assert.ok(result.sources.some((source) => source.url === "https://voter.example/history#vice-presidents"));
  assert.ok(!JSON.stringify(result.content).includes("ideology"));
});

test("get_us_history answers party control for the 97th Congress and by year", async () => {
  const senate = await executeChatTool("get_us_history", { kind: "congress", congress: 97 }, ctx);
  assert.equal(senate.ok, true);
  if (!senate.ok) return;
  const row = (senate.content.congresses as Array<{ senate: { controllingParty: string; seats: string }; house: { controllingParty: string }; presidentAtStart: string }>)[0];
  assert.equal(row.senate.controllingParty, "Republican");
  assert.equal(row.senate.seats, "53 Republican, 46 Democratic, 1 other");
  assert.equal(row.house.controllingParty, "Democratic");
  assert.equal(row.presidentAtStart, "Jimmy Carter");
  assert.ok(senate.sources.some((source) => source.url === "https://www.senate.gov/about/parties-leadership/party-division.htm"));
  assert.ok(senate.sources.some((source) => source.url.startsWith("https://history.house.gov/")));
  const byYear = await executeChatTool("get_us_history", { kind: "congress", year: 1981 }, ctx);
  assert.equal(byYear.ok && byYear.records, 2);
  const president = await executeChatTool("get_us_history", { kind: "president", year: 1981 }, ctx);
  assert.equal(president.ok && president.records, 2);
});

test("get_us_history filters by party and chamber without mixing party names", async () => {
  const result = await executeChatTool("get_us_history", { kind: "congress", party: "Republican", chamber: "senate", limit: 50 }, ctx);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const rows = result.content.congresses as Array<{ number: number; senate: { controllingParty: string } }>;
  assert.ok(rows.length > 20);
  assert.ok(rows.every((item) => item.senate.controllingParty === "Republican"));
  assert.ok(!rows.some((item) => item.number === 8), "the 8th Senate was Democratic-Republican");
  const both = await executeChatTool("get_us_history", { kind: "congress", party: "democrats", limit: 50 }, ctx);
  assert.ok(both.ok && (both.content.congresses as Array<{ number: number }>).some((item) => item.number === 111));
});

test("get_us_history rejects bad input and says nothing when nothing matches", async () => {
  for (const input of [{}, { kind: "senator" }, { kind: "congress", congress: 121 }, { kind: "congress", congress: 1.5 }, { kind: "president", year: 1700 }, { kind: "president", name: "x".repeat(200) }, { kind: "congress", chamber: "court" }, { kind: "president", limit: 0 }]) {
    const result = await executeChatTool("get_us_history", input, ctx);
    assert.equal(result.ok, false, JSON.stringify(input));
  }
  for (const input of [{ kind: "president", year: 2050 }, { kind: "vice_president", year: 2027 }, { kind: "congress", year: 2029 }]) {
    const result = await executeChatTool("get_us_history", input, ctx);
    assert.equal(result.ok, false, `${JSON.stringify(input)} is past the records`);
  }
  const lastYear = await executeChatTool("get_us_history", { kind: "congress", year: 2028 }, ctx);
  assert.equal(lastYear.ok && lastYear.records, 1);
  const none = await executeChatTool("get_us_history", { kind: "president", name: "Nobody Atall" }, ctx);
  assert.equal(none.ok && none.records, 0);
});

test("get_us_history returns the one term that matches a Congress, not every term by the same person", async () => {
  const result = await executeChatTool("get_us_history", { kind: "president", congress: 49 }, ctx);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const rows = result.content.presidents as Array<{ number: number; vicePresidents: Array<{ name: string }> }>;
  assert.deepEqual(rows.map((row) => row.number), [22]);
  assert.deepEqual(rows[0].vicePresidents.map((vp) => vp.name), ["Thomas A. Hendricks"]);
  const second = await executeChatTool("get_us_history", { kind: "president", congress: 53 }, ctx);
  assert.deepEqual(second.ok && (second.content.presidents as Array<{ number: number }>).map((row) => row.number), [24]);
});

test("the tool is registered and the prompt points to it", () => {
  const spec = CHAT_TOOL_SPECS.find((tool) => tool.name === "get_us_history");
  assert.ok(spec);
  assert.match(CHAT_SYSTEM_PROMPT, /get_us_history/);
});

type Seen = Parameters<ConverseFn>[0];

function model(steps: ConverseResponse[]): ConverseFn & { seen: Seen[] } {
  const seen: Seen[] = [];
  const fn = (async (input: Seen) => {
    seen.push({ ...input, messages: JSON.parse(JSON.stringify(input.messages)) });
    const step = steps[seen.length - 1];
    if (!step) throw new Error("unexpected converse call");
    return step;
  }) as ConverseFn & { seen: Seen[] };
  fn.seen = seen;
  return fn;
}

test("Ask calls get_us_history for a vice president question and the model sees the answer", async () => {
  const converse = model([
    { stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: "t1", name: "get_us_history", input: { kind: "vice_president", president: "Lincoln" } } }] } },
    { stopReason: "end_turn", message: { role: "assistant", content: [{ text: JSON.stringify({ answer_markdown: "Hannibal Hamlin, then Andrew Johnson.", sources: [], refused: false, mode: "factual" }) }] } },
  ]);
  const chatDeps: ChatDeps = {
    env: { CANDATE_CHAT_ENABLED: "true" },
    now,
    repository: () => new MemoryVoterRepository(),
    converse,
    siteRoot: "https://voter.example",
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }),
  };
  const response = await postChat(
    new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.77" }, body: JSON.stringify({ message: "Who was vice president under Lincoln?" }) }),
    chatDeps,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { answer_markdown: string; refused: boolean };
  assert.equal(body.refused, false);
  assert.match(body.answer_markdown, /Hamlin/);
  assert.equal(converse.seen.length, 2);
  const toolResult = JSON.stringify(converse.seen[1]?.messages);
  assert.match(toolResult, /Hannibal Hamlin/);
  assert.match(toolResult, /Andrew Johnson/);
});

test("Ask keeps a history answer that names years when the Ask page sends cycle 2026 and a state", async () => {
  const text = "**Hannibal Hamlin** (1861–1865) and **Andrew Johnson** (1865) served under Lincoln.\n\nThe 97th Congress sat from 1981 to 1983. Republicans held the Senate in those years.";
  const converse = model([
    { stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: "t1", name: "get_us_history", input: { kind: "vice_president", president: "Lincoln" } } }] } },
    { stopReason: "end_turn", message: { role: "assistant", content: [{ text: JSON.stringify({ answer_markdown: text, sources: [{ title: "History: presidents and Congress — THE VOTE", url: "https://voter.example/history#vice-presidents", as_of: "2026-12-03" }], refused: false, mode: "factual" }) }] } },
  ]);
  const chatDeps: ChatDeps = {
    env: { CANDATE_CHAT_ENABLED: "true" },
    now,
    repository: () => new MemoryVoterRepository(),
    converse,
    siteRoot: "https://voter.example",
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }),
  };
  const response = await postChat(
    new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.78" }, body: JSON.stringify({ message: "Who was vice president under Lincoln?", cycle: 2026, state: "KY" }) }),
    chatDeps,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as { answer_markdown: string; sources: Array<{ url: string }> };
  assert.match(body.answer_markdown, /1861–1865/);
  assert.match(body.answer_markdown, /97th Congress/);
  assert.ok(!/I can only use/.test(body.answer_markdown));
  assert.equal(body.sources.length, 1);
});

test("a history answer without usable model prose is not called an FEC summary and keeps its own as_of", async () => {
  const empty: ConverseResponse = { stopReason: "end_turn", message: { role: "assistant", content: [{ text: "" }] } };
  const converse = model([
    { stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: "t1", name: "get_us_history", input: { kind: "vice_president", president: "Lincoln" } } }] } },
    empty,
    empty,
  ]);
  const chatDeps: ChatDeps = {
    env: { CANDATE_CHAT_ENABLED: "true" },
    now,
    repository: () => {
      const repo = new MemoryVoterRepository();
      repo.getWatermark = async () => ({ updatedAt: "2026-12-08T22:00:00.000Z" }) as Awaited<ReturnType<MemoryVoterRepository["getWatermark"]>>;
      return repo;
    },
    converse,
    siteRoot: "https://voter.example",
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }),
  };
  const response = await postChat(
    new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.79" }, body: JSON.stringify({ message: "Who was vice president under Lincoln?" }) }),
    chatDeps,
  );
  const body = (await response.json()) as { answer_markdown: string; sources: Array<{ as_of: string }>; refreshedAt?: string };
  assert.ok(!/FEC/.test(body.answer_markdown), body.answer_markdown);
  assert.match(body.answer_markdown, /history records/);
  assert.match(body.answer_markdown, /Hannibal Hamlin \(Republican\), 15th vice president/);
  assert.ok(!/^- \d+\./m.test(body.answer_markdown));
  assert.equal(body.refreshedAt, undefined);
  assert.ok(body.sources.length > 0);
  assert.ok(body.sources.every((source) => source.as_of === HISTORY_RETRIEVED_AT), JSON.stringify(body.sources));
});

test("the history page lists every row, links its sources and keeps tables labelled", () => {
  (globalThis as { React?: typeof React }).React = React;
  const html = renderToStaticMarkup(React.createElement(HistoryPage));
  assert.match(html, /<h1[^>]*>History: presidents and Congress<\/h1>/);
  assert.equal((html.match(/id="president-\d+"/g) ?? []).length, 47);
  assert.equal((html.match(/id="vice-president-\d+"/g) ?? []).length, 50);
  assert.equal((html.match(/id="congress-\d+"/g) ?? []).length, 120);
  assert.equal((html.match(/<caption/g) ?? []).length, 3);
  assert.equal((html.match(/role="region"/g) ?? []).length, 3);
  assert.match(html, /href="https:\/\/www\.senate\.gov\/about\/parties-leadership\/party-division\.htm"/);
  assert.match(html, /href="https:\/\/history\.house\.gov\//);
  assert.match(html, /53 Republican, 46 Democratic, 1 other/);
  assert.match(html, /unofficial until certified/);
  assert.ok(html.indexOf('id="congress-120"') < html.indexOf('id="congress-1"'), "newest Congress first");
  assert.ok(!/style="[^"]*#[0-9a-f]{3,6}/i.test(html), "no hard-coded colors");
  assert.ok(!/ideology/i.test(html), "ideology scores stay out of the page");
});

test("history is linked from the footer menu, search index and sitemap", () => {
  const chrome = readFileSync("src/components/layout/Chrome.tsx", "utf8");
  assert.match(chrome, /href="\/history"/);
  assert.match(readFileSync("src/lib/tv/site-index.ts", "utf8"), /h: "\/history"/);
  assert.match(readFileSync("src/app/sitemap.ts", "utf8"), /"\/history"/);
});

test("the history file has no new hard-coded colors in its styles", () => {
  const css = styles;
  const start = css.indexOf("/* History page");
  const end = css.indexOf("/* ====", start);
  const block = css.slice(start, end === -1 ? undefined : end);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), "history styles use theme tokens only");
});
