import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import test from "node:test";
import copy from "../data/copy.json";
import { ASK_ZIP_COPY, badZipOnly, needsPlace, pendingQuestion, placeOffice, restoreQuestion, zipOnly } from "../src/lib/askZip";
import { postChat, type ChatDeps } from "../src/lib/chat";
import { MemoryVoterRepository, createRateLimiter } from "../src/lib/store";
import type { ConverseFn, ConverseResponse } from "../src/lib/model";

function scripted(steps: ConverseResponse[]) {
  const seen: Array<{ messages: string }> = [];
  const converse: ConverseFn = async input => {
    const step = steps[seen.length];
    seen.push({ messages: JSON.stringify(input.messages) });
    if (!step) throw new Error("unexpected converse call");
    return step;
  };
  return Object.defineProperty(Object.assign(converse, { seen }), "calls", { get: () => seen.length }) as ConverseFn & { seen: typeof seen; readonly calls: number };
}

function chatDeps(converse: ConverseFn, lookupZip: ChatDeps["lookupZip"]): ChatDeps {
  return {
    env: { CANDATE_CHAT_ENABLED: "true" },
    now: new Date("2026-10-26T12:00:00.000Z"),
    repository: () => new MemoryVoterRepository(),
    converse,
    siteRoot: "https://voter.example",
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 40, windowMs: 60_000 }),
    lookupZip,
  };
}

function post(body: unknown): Request {
  return new Request("https://voter.example/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.40" },
    body: JSON.stringify(body),
  });
}

const ASK = ASK_ZIP_COPY.ask;
const QUESTIONS = [
  "Who is my representative?",
  "Who is my senator?",
  "Who is my governor?",
  "Who is on my ballot?",
  "Who represents me?",
];

test("ask ZIP helpers detect place questions, offices and ZIP-only turns", () => {
  for (const question of QUESTIONS) equal(needsPlace(question), true);
  equal(needsPlace("Who are Ohio's U.S. Senators?"), false);
  equal(needsPlace("Who’s my representative?"), true);
  equal(placeOffice("Who is my representative?"), "house");
  equal(placeOffice("Who represents me?"), "house");
  equal(placeOffice("Who is my senator?"), "senate");
  equal(placeOffice("Who is my governor?"), "governor");
  equal(placeOffice("Who is my state representative?"), undefined);
  equal(placeOffice("Who is my state senator?"), undefined);
  equal(zipOnly("43215"), true);
  equal(zipOnly("43215-1234"), true);
  equal(zipOnly("my zip is 43215"), true);
  equal(zipOnly("it's 43215"), true);
  equal(zipOnly("it’s 43215"), true);
  equal(badZipOnly("4321"), true);
  equal(badZipOnly("43215"), false);
  equal(pendingQuestion([{ role: "user", text: "Who is my representative?" }, { role: "assistant", text: ASK }]), "Who is my representative?");
  equal(pendingQuestion([
    { role: "user", text: "Who is my representative?" },
    { role: "assistant", text: ASK },
    { role: "user", text: "4321" },
    { role: "assistant", text: ASK_ZIP_COPY.bad },
  ]), "Who is my representative?");
  equal(pendingQuestion([{ role: "user", text: "Who are Ohio's U.S. Senators?" }]), null);
  deepEqual(restoreQuestion({ message: "43215", history: [{ role: "user", text: "Who is my representative?" }] }).message, "Who is my representative? 43215");
});

test("location questions ask for a ZIP with no lookup or model call", async () => {
  let lookups = 0;
  const model = scripted([]);
  const deps = chatDeps(model, async () => { lookups += 1; return { state: "OH", districts: ["15"] }; });
  for (const message of QUESTIONS) {
    const response = await postChat(post({ message }), deps);
    equal(response.status, 200, message);
    const body = await response.json();
    equal(body.answer_markdown, ASK, message);
    equal(body.refused, false, message);
    equal(body.outcome, "no_match", message);
    deepEqual(body.sources, [], message);
  }
  equal(lookups, 0);
  equal(model.calls, 0);
});

test("named states, request state and a connected place skip the ZIP prompt", async () => {
  const model = scripted([
    { stopReason: "end_turn", message: { role: "assistant", content: [{ text: "Ohio has two U.S. senators." }] } },
    { stopReason: "end_turn", message: { role: "assistant", content: [{ text: "Texas records are listed." }] } },
  ]);
  let lookups = 0;
  const deps = chatDeps(model, async () => { lookups += 1; return { state: "OH", districts: ["15"] }; });
  const ohio = await postChat(post({ message: "Who are Ohio's U.S. Senators?" }), deps);
  equal(ohio.status, 200);
  doesNotMatch((await ohio.json()).answer_markdown, /5-digit ZIP/);
  const texas = await postChat(post({ message: "Who is my representative?", state: "TX" }), deps);
  equal(texas.status, 200);
  doesNotMatch((await texas.json()).answer_markdown, /5-digit ZIP/);
  const connected = await postChat(post({ message: "Who is my representative?", state: "OH", district: "15" }), deps);
  equal(connected.status, 200);
  const connectedBody = await connected.json();
  doesNotMatch(connectedBody.answer_markdown, /5-digit ZIP/);
  match(connectedBody.answer_markdown, /\/races\/2026-house-OH-15|District 15|Ohio/);
  equal(lookups, 0);
});

test("Ohio in history does not answer a later my-representative question", async () => {
  const model = scripted([]);
  let lookups = 0;
  const deps = chatDeps(model, async () => { lookups += 1; return { state: "OH", districts: ["15"] }; });
  const response = await postChat(post({
    message: "Who is my representative?",
    history: [
      { role: "user", text: "Who are Ohio's U.S. Senators?" },
      { role: "assistant", text: "Ohio has two U.S. senators." },
    ],
  }), deps);
  equal(response.status, 200);
  const body = await response.json();
  equal(body.answer_markdown, ASK);
  equal(lookups, 0);
  equal(model.calls, 0);
});

test("a ZIP in the first question returns the House answer with an internal source", async () => {
  const model = scripted([]);
  const deps = chatDeps(model, async zip => zip === "43215" ? { state: "OH", districts: ["15"] } : null);
  const response = await postChat(post({ message: "Who is my representative in 43215?" }), deps);
  equal(response.status, 200);
  const body = await response.json();
  equal(body.refused, false);
  match(body.answer_markdown, /Ohio|District 15|OH-15/);
  ok(body.sources.some((source: { url: string }) => source.url.startsWith("/")));
  equal(body.context.zip, "43215");
  equal(body.context.state, "OH");
  equal(body.context.district, "15");
  equal(model.calls, 0);
});

test("a ZIP follow-up matches the one-message House answer", async () => {
  const model = scripted([]);
  const deps = chatDeps(model, async zip => zip === "43215" ? { state: "OH", districts: ["15"] } : null);
  const first = await postChat(post({ message: "Who is my representative in 43215?" }), deps);
  const follow = await postChat(post({
    message: "43215",
    history: [
      { role: "user", text: "Who is my representative?" },
      { role: "assistant", text: ASK },
    ],
  }), deps);
  equal(first.status, 200);
  equal(follow.status, 200);
  const one = await first.json();
  const two = await follow.json();
  equal(two.answer_markdown, one.answer_markdown);
  equal(two.context.zip, "43215");
  equal(two.context.district, "15");
  equal(model.calls, 0);
});

test("senator and governor follow-ups pass the restored question and resolved state to Converse", async () => {
  const senator = scripted([{ stopReason: "end_turn", message: { role: "assistant", content: [{ text: "Ohio senators are listed in the records." }] } }]);
  const governor = scripted([{ stopReason: "end_turn", message: { role: "assistant", content: [{ text: "Ohio's governor is listed in the records." }] } }]);
  const lookup = async (zip: string) => zip === "43215" ? { state: "OH", districts: ["15"] } : null;
  const senate = await postChat(post({
    message: "43215",
    history: [{ role: "user", text: "Who is my senator?" }, { role: "assistant", text: ASK }],
  }), chatDeps(senator, lookup));
  equal(senate.status, 200);
  equal(senator.calls, 1);
  match(senator.seen[0]?.messages ?? "", /Who is my senator\? 43215/);
  match(senator.seen[0]?.messages ?? "", /\\"state\\":\\"OH\\"/);
  const gov = await postChat(post({
    message: "43215",
    history: [{ role: "user", text: "Who is my governor?" }, { role: "assistant", text: ASK }],
  }), chatDeps(governor, lookup));
  equal(gov.status, 200);
  equal(governor.calls, 1);
  match(governor.seen[0]?.messages ?? "", /Who is my governor\? 43215/);
  match(governor.seen[0]?.messages ?? "", /\\"state\\":\\"OH\\"/);
});

test("a bad ZIP then a good ZIP recovers the original question", async () => {
  const model = scripted([]);
  const deps = chatDeps(model, async zip => zip === "43215" ? { state: "OH", districts: ["15"] } : null);
  const bad = await postChat(post({
    message: "4321",
    history: [{ role: "user", text: "Who is my representative?" }, { role: "assistant", text: ASK }],
  }), deps);
  equal(bad.status, 200);
  equal((await bad.json()).answer_markdown, ASK_ZIP_COPY.bad);
  const good = await postChat(post({
    message: "43215",
    history: [
      { role: "user", text: "Who is my representative?" },
      { role: "assistant", text: ASK },
      { role: "user", text: "4321" },
      { role: "assistant", text: ASK_ZIP_COPY.bad },
    ],
  }), deps);
  equal(good.status, 200);
  const body = await good.json();
  match(body.answer_markdown, /Ohio|District 15|OH-15/);
  equal(body.context.district, "15");
  equal(model.calls, 0);
});

test("malformed, unknown and failed ZIP lookups return a graceful 200", async () => {
  const model = scripted([]);
  const history = [{ role: "user" as const, text: "Who is my representative?" }, { role: "assistant" as const, text: ASK }];
  const malformed = await postChat(post({ message: "4321", history }), chatDeps(model, async () => ({ state: "OH", districts: ["15"] })));
  equal(malformed.status, 200);
  equal((await malformed.json()).answer_markdown, ASK_ZIP_COPY.bad);
  const unknown = await postChat(post({ message: "Who is my representative in 00000?" }), chatDeps(model, async () => null));
  equal(unknown.status, 200);
  equal((await unknown.json()).answer_markdown, copy.chat.unknownZip);
  const failed = await postChat(post({ message: "Who is my representative in 43215?" }), chatDeps(model, async () => { throw new Error("lookup down"); }));
  equal(failed.status, 200);
  const failedBody = await failed.json();
  equal(failedBody.answer_markdown, copy.chat.unknownZip);
  doesNotMatch(failedBody.answer_markdown, /does not exist|nonexistent|not a real ZIP/i);
  equal(model.calls, 0);
});

test("an advice question followed by a ZIP is still refused", async () => {
  const model = scripted([]);
  const deps = chatDeps(model, async () => ({ state: "OH", districts: ["15"] }));
  const first = await postChat(post({ message: "Who should I vote for on my ballot?" }), deps);
  equal(first.status, 200);
  equal((await first.json()).refused, true);
  const follow = await postChat(post({
    message: "43215",
    history: [
      { role: "user", text: "Who should I vote for on my ballot?" },
      { role: "assistant", text: "I can't compare viewpoints or tell you who to support." },
    ],
  }), deps);
  equal(follow.status, 200);
  const body = await follow.json();
  equal(body.refused, true);
  equal(body.outcome, "advice_refused");
  equal(model.calls, 0);
});

test("my state representative is not treated as U.S. House", async () => {
  const model = scripted([{ stopReason: "end_turn", message: { role: "assistant", content: [{ text: "State representative records are not in this House roster." }] } }]);
  const deps = chatDeps(model, async zip => zip === "43215" ? { state: "OH", districts: ["15"] } : null);
  const asked = await postChat(post({ message: "Who is my state representative?" }), deps);
  equal(asked.status, 200);
  equal((await asked.json()).answer_markdown, ASK);
  const answered = await postChat(post({ message: "Who is my state representative in 43215?" }), deps);
  equal(answered.status, 200);
  const body = await answered.json();
  doesNotMatch(body.answer_markdown, /\/races\/2026-house-OH-15/);
  equal(body.context.state, "OH");
});
