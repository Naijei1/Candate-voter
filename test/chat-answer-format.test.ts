import assert from "node:assert/strict";
import test from "node:test";
import { finalizeAnswer, parseModelAnswer, proseFromModelText } from "../src/lib/chat/answer";
import { postChat, type ChatDeps } from "../src/lib/chat/handler";
import { createRateLimiter } from "../src/lib/chat/rate-limit";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import type { ConverseFn, ConverseResponse } from "../src/lib/chat/types";

const json = (markdown: string) =>
  JSON.stringify({ answer_markdown: markdown, sources: [], refused: false, mode: "factual" });

test("JSON extraction takes the answer object from prose, fences and trailing text", () => {
  const cases = [
    json("Plain."),
    "```json\n" + json("Fenced.") + "\n```",
    "Here is the answer:\n" + json("After prose."),
    json("Before prose.") + "\n\nLet me know if you need more.",
    '<thinking>plan</thinking>Sure.\n```json\n' + json("Thinking and fence.") + "\n```\nDone.",
    '{"note":"other"}\n' + json("Second object."),
    json('Braces {inside} a "quoted" string.'),
  ];
  const expected = ["Plain.", "Fenced.", "After prose.", "Before prose.", "Thinking and fence.", "Second object.", 'Braces {inside} a "quoted" string.'];
  cases.forEach((text, i) => assert.equal(parseModelAnswer(text)?.answer_markdown, expected[i], text));
  assert.equal(parseModelAnswer("California has 57 counties."), null);
  assert.equal(parseModelAnswer('{"answer_markdown": "cut off'), null);
});

test("proseFromModelText removes thinking, fences and an embedded answer object", () => {
  assert.equal(proseFromModelText("<thinking>x</thinking>California has 57 counties."), "California has 57 counties.");
  assert.equal(proseFromModelText("Andy Barr won.\n\n```json\n" + json("Andy Barr won.") + "\n```"), "Andy Barr won.");
  assert.equal(proseFromModelText("<thinking>only thoughts"), null);
});

const tool = (name = "get_local_governments", input: Record<string, unknown> = { state: "CA" }): ConverseResponse => ({
  stopReason: "tool_use",
  message: { role: "assistant", content: [{ toolUse: { toolUseId: `t-${name}`, name, input } }] },
});
const text = (value: string): ConverseResponse => ({
  stopReason: "end_turn",
  message: { role: "assistant", content: [{ text: value }] },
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

function deps(converse: ConverseFn): ChatDeps {
  return {
    env: { CANDATE_CHAT_ENABLED: "true" },
    now: new Date("2026-12-08T12:00:00Z"),
    repository: () => new MemoryVoterRepository(),
    converse,
    siteRoot: "https://voter.example",
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }),
  };
}

async function ask(converse: ConverseFn, message = "How many counties and school districts does California have?") {
  const response = await postChat(
    new Request("https://voter.example/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.77" },
      body: JSON.stringify({ message, state: "CA" }),
    }),
    deps(converse),
  );
  return (await response.json()) as { answer_markdown: string; sources: Array<{ url: string }>; refused: boolean };
}

const PROSE = "California has 57 counties and 1,056 school districts, per the U.S. Census Bureau.";

test("a JSON reply, even wrapped in prose, is used without a retry", async () => {
  const converse = model([tool(), text("Answer:\n```json\n" + json("**California** has 57 counties.") + "\n```")]);
  const body = await ask(converse);
  assert.equal(converse.seen.length, 2);
  assert.match(body.answer_markdown, /57 counties/);
});

test("a prose reply gets one JSON reminder, and the retried JSON answer is used", async () => {
  const converse = model([tool(), text(PROSE), text(json("California has **57 counties** and 1,056 school districts."))]);
  const body = await ask(converse);
  assert.equal(converse.seen.length, 3);
  assert.equal(converse.seen[2]?.noTools, true);
  assert.match(JSON.stringify(converse.seen[2]?.messages.at(-1)), /required format/);
  assert.match(body.answer_markdown, /57 counties/);
  assert.doesNotMatch(body.answer_markdown, /Based on public FEC records:\n\n- /);
});

test("when the reminder also fails, the prose answer is shown with the tool citations", async () => {
  const converse = model([tool(), text(PROSE), text("Still prose: California has 57 counties.")]);
  const body = await ask(converse);
  assert.equal(converse.seen.length, 3);
  assert.match(body.answer_markdown, /57 counties/);
  assert.doesNotMatch(body.answer_markdown, /Based on public FEC records:\n\n- /);
  assert.equal(body.refused, false);
  assert.ok(body.sources.length > 0);
  assert.ok(body.sources.some((source) => /census\.gov|voter\.example\/states\/ca\/local-governments/.test(source.url)));
});

test("prose that cites a link the tools did not return falls back to the record list", async () => {
  const bad = "California has 57 counties. See https://example.com/made-up-page for details.";
  const converse = model([tool(), text(bad), text(bad)]);
  const body = await ask(converse);
  assert.doesNotMatch(body.answer_markdown, /example\.com/);
  assert.match(body.answer_markdown, /^- /m);
});

test("a reply that is already JSON needs no retry, and no retry runs without tool records", async () => {
  const converse = model([text("Just chatting about nothing.")]);
  await ask(converse, "Who are California's senators?");
  assert.equal(converse.seen.length, 1);
});

test("finalizeAnswer keeps the record list when prose is not accepted", () => {
  const result = finalizeAnswer({
    modelText: PROSE,
    toolRecords: 2,
    toolSources: [{ title: "T", url: "https://voter.example/x", as_of: "2026-06-30" }],
    snippets: ["County of Alameda (County)"],
    groundedText: "",
    toolsCalled: 1,
  });
  assert.match(result.answer_markdown, /Based on public FEC records/);
});

test("a reply cut off at the token cap after the full prose answer is recovered, without a retry", async () => {
  const prose = "California has 57 counties and 1,056 school districts, per the U.S. Census Bureau.";
  const truncated: ConverseResponse = {
    stopReason: "max_tokens",
    message: { role: "assistant", content: [{ text: `${prose}\n\n{"answer_markdown":"${prose}","sources":[{"title":"California local governments — THE VOTE","url":"https://voter.example/states/ca/local` }] },
  };
  const converse = model([tool(), truncated]);
  const body = await ask(converse);
  assert.equal(converse.seen.length, 2);
  assert.equal(body.answer_markdown, prose);
  assert.ok(body.sources.length > 0);
});

test("a cut-off reply with no tool records is still reported as incomplete", async () => {
  const converse = model([{ stopReason: "max_tokens", message: { role: "assistant", content: [{ text: "Partial" }] } }]);
  const response = await postChat(
    new Request("https://voter.example/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.78" },
      body: JSON.stringify({ message: "Who are California's senators?" }),
    }),
    deps(converse),
  );
  assert.equal(response.status, 503);
});
