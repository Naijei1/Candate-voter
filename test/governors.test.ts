import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { postChat, type ChatDeps } from "../src/lib/chat/handler";
import { CHAT_SYSTEM_PROMPT } from "../src/lib/chat/prompt";
import { NO_PARTY_RECORD_MARKDOWN, partyTerms } from "../src/lib/chat/party-grounding";
import { createRateLimiter } from "../src/lib/chat/rate-limit";
import { CHAT_TOOL_SPECS, executeChatTool } from "../src/lib/chat/tools";
import type { ConverseFn, ConverseResponse } from "../src/lib/chat/types";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { governorOf, governors, GOVERNORS_AS_OF } from "../src/lib/governors/us-governors";
import { GOVERNOR_SOURCE_HOSTS } from "../src/lib/governors/source-hosts";
import { citationLink } from "../src/lib/chat/ui";
import { STATE_CODES } from "../src/lib/states";

const now = new Date("2026-12-09T12:00:00Z");
const ctx = { repo: new MemoryVoterRepository(), env: {}, now, root: "https://voter.example" };

test("the governors file has one verified row for each of the 50 states", () => {
  const rows = governors();
  assert.equal(rows.length, 50);
  assert.deepEqual(rows.map((row) => row.state).sort(), [...STATE_CODES].sort());
  assert.match(GOVERNORS_AS_OF, /^\d{4}-\d{2}-\d{2}$/);
  for (const row of rows) {
    assert.ok(row.name && row.party, `${row.state} has a name and a party`);
    assert.match(row.party ?? "", /^(Democratic|Republican)$/, row.state);
    assert.match(row.termStart ?? "", /^\d{4}-\d{2}-\d{2}$/, row.state);
    assert.match(row.inOfficeSince ?? "", /^\d{4}-\d{2}-\d{2}$/, row.state);
    assert.ok((row.inOfficeSince ?? "") <= (row.termStart ?? ""), row.state);
    assert.ok(row.verifiedBy.includes("nga"), `${row.state} was read from NGA`);
    assert.ok(row.verifiedBy.length >= 2, `${row.state} passed a second check`);
    assert.ok(row.sources.length >= 1 && row.sources.every((source) => /^https:\/\//.test(source.url)), row.state);
  }
});

test("every governor source link can be shown as a citation", () => {
  const hosts = new Set(GOVERNOR_SOURCE_HOSTS);
  for (const row of governors()) {
    for (const source of row.sources) {
      assert.ok(hosts.has(new URL(source.url).hostname), `${row.state}: ${source.url} host is listed`);
      assert.ok(citationLink(source.url), `${row.state}: ${source.url} is a valid citation`);
    }
  }
});

test("Kentucky's governor is Andy Beshear, a Democrat", () => {
  const ky = governorOf("KY");
  assert.equal(ky?.name, "Andy Beshear");
  assert.equal(ky?.party, "Democratic");
  assert.equal(ky?.inOfficeSince, "2019-12-10");
  assert.equal(ky?.termEndsYear, 2027);
});

test("get_state_executives returns the Kentucky governor with sources and the as-of date", async () => {
  const result = await executeChatTool("get_state_executives", { state: "ky" }, ctx);
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.equal(result.records, 1);
  const content = result.content as { governors: Array<{ name: string; party: string; seat: string }>; asOf: string };
  assert.equal(content.governors[0].name, "Andy Beshear");
  assert.equal(content.governors[0].party, "Democratic");
  assert.equal(content.governors[0].seat, "Governor of Kentucky");
  assert.equal(content.asOf, GOVERNORS_AS_OF);
  assert.ok(result.sources.some((source) => source.url === "https://www.nga.org/governors/kentucky/"));
  assert.ok(result.sources.every((source) => source.as_of === GOVERNORS_AS_OF));
});

test("get_state_executives lists governors by party and says nothing for other offices", async () => {
  const republicans = await executeChatTool("get_state_executives", { party: "Republicans" }, ctx);
  assert.ok(republicans.ok && republicans.records === 25);
  const lieutenant = await executeChatTool("get_state_executives", { state: "KY", office: "lieutenant governor" }, ctx);
  assert.ok(lieutenant.ok);
  if (lieutenant.ok) {
    assert.equal(lieutenant.records, 0);
    assert.match(JSON.stringify(lieutenant.content), /do not guess/i);
  }
  const bad = await executeChatTool("get_state_executives", { state: "Kentucky" }, ctx);
  assert.equal(bad.ok, false);
  const none = await executeChatTool("get_state_executives", {}, ctx);
  assert.equal(none.ok, false);
});

test("the tool is registered and the prompt points to it and states the grounding rule", () => {
  assert.ok(CHAT_TOOL_SPECS.some((spec) => spec.name === "get_state_executives"));
  assert.match(CHAT_SYSTEM_PROMPT, /get_state_executives/);
  assert.match(CHAT_SYSTEM_PROMPT, /I don't have that record/);
});

test("party words are found in prose, with compound names kept whole", () => {
  assert.deepEqual([...partyTerms("Andy Beshear is a Democrat.")], ["democratic"]);
  assert.deepEqual([...partyTerms("Lincoln was a Republican; Jefferson a Democratic-Republican.")].sort(), ["democratic-republican", "republican"]);
  assert.deepEqual([...partyTerms("Minnesota's Democratic-Farmer-Labor Party")], ["democratic"]);
  assert.equal(partyTerms("No party is named here.").size, 0);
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
const tool = (name: string, input: Record<string, unknown>): ConverseResponse => ({
  stopReason: "tool_use",
  message: { role: "assistant", content: [{ toolUse: { toolUseId: `t-${name}`, name, input } }] },
});
const text = (value: string): ConverseResponse => ({ stopReason: "end_turn", message: { role: "assistant", content: [{ text: value }] } });
const json = (markdown: string) => JSON.stringify({ answer_markdown: markdown, sources: [], refused: false, mode: "factual" });

function deps(converse: ConverseFn): ChatDeps {
  return {
    env: { CANDATE_CHAT_ENABLED: "true" },
    now,
    repository: () => new MemoryVoterRepository(),
    converse,
    siteRoot: "https://voter.example",
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 50, windowMs: 60_000 }),
  };
}
type Body = { answer_markdown: string; refused: boolean; sources: Array<{ url: string }> };
async function ask(converse: ConverseFn, message: string, extra: Record<string, unknown> = {}) {
  const response = await postChat(
    new Request("https://voter.example/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.92" },
      body: JSON.stringify({ message, ...extra }),
    }),
    deps(converse),
  );
  return { status: response.status, body: (await response.json()) as Body };
}

const KY_Q = "Which party does the governor of Kentucky belong to?";

test("KY governor: the party comes from the record", async () => {
  const converse = model([tool("get_state_executives", { state: "KY" }), text(json("**Andy Beshear**, the governor of Kentucky, is a Democrat."))]);
  const { body } = await ask(converse, KY_Q);
  assert.equal(body.refused, false);
  assert.match(body.answer_markdown, /Beshear/);
  assert.match(body.answer_markdown, /Democrat/);
  assert.doesNotMatch(body.answer_markdown, /Republican/);
  assert.ok(body.sources.some((source) => source.url === "https://www.nga.org/governors/kentucky/"));
});

test("KY governor: a wrong party in the model's answer is replaced by the record", async () => {
  const converse = model([tool("get_state_executives", { state: "KY" }), text(json("The governor of Kentucky belongs to the Republican Party."))]);
  const { body } = await ask(converse, KY_Q);
  assert.doesNotMatch(body.answer_markdown, /Republican/);
  assert.match(body.answer_markdown, /Andy Beshear/);
  assert.match(body.answer_markdown, /Democratic/);
  assert.match(body.answer_markdown, /^From THE VOTE's records/);
});

test("KY governor: a party guessed from the state's Congress delegation is replaced by the governor record", async () => {
  // Only the Congress tool ran; the governor is not on those records, so the governor record is fetched.
  const converse = model([
    tool("list_officeholders", { state: "KY" }),
    text(json("The governor is not in my records, but Kentucky's senators are Republican, so the governor is probably a Republican.")),
  ]);
  const { body } = await ask(converse, KY_Q);
  assert.doesNotMatch(body.answer_markdown, /Republican/);
  assert.match(body.answer_markdown, /Andy Beshear/);
  assert.match(body.answer_markdown, /Democratic/);
  assert.equal(body.refused, false);
});

test("KY governor: an answer with no tool call at all is replaced by the governor record", async () => {
  const converse = model([text(json("The governor of Kentucky is a Republican."))]);
  const { body } = await ask(converse, KY_Q);
  assert.doesNotMatch(body.answer_markdown, /Republican/);
  assert.match(body.answer_markdown, /Andy Beshear/);
  assert.match(body.answer_markdown, /Democratic/);
});

test("a person with no record and no tool call is \"I don't have that record\"", async () => {
  const converse = model([text(json("Jane Nobody is a Republican."))]);
  const { body } = await ask(converse, "What party is Jane Nobody?");
  assert.equal(body.answer_markdown, NO_PARTY_RECORD_MARKDOWN);
  assert.equal(body.refused, true);
});

test("an office with no data returns \"I don't have that record\"", async () => {
  for (const [question, call] of [
    ["Which party does the lieutenant governor of Kentucky belong to?", { state: "KY", office: "lieutenant governor" }],
    ["Which party does the mayor of Lexington belong to?", { state: "KY", office: "mayor" }],
    ["What party is the attorney general of Ohio?", { state: "OH", office: "attorney general" }],
  ] as const) {
    const converse = model([tool("get_state_executives", call), text(json("It is a Republican."))]);
    const { body } = await ask(converse, question);
    assert.match(body.answer_markdown, /^I don't have that record/, question);
    assert.doesNotMatch(body.answer_markdown, /^.*\bis a Republican/, question);
    assert.equal(body.refused, true, question);
  }
});

test("a named person with no record is not given a party", async () => {
  const converse = model([tool("list_officeholders", { state: "VT", office: "senate" }), text(json("Jane Q. Nobody is a Democrat."))]);
  const { body } = await ask(converse, "What party is Jane Nobody?");
  assert.equal(body.answer_markdown, NO_PARTY_RECORD_MARKDOWN);
});

test("a senator's party must be on that senator's record, not another state's", async () => {
  const converse = model([tool("list_officeholders", { state: "VT", office: "senate" }), text(json("Vermont's senators include a Republican."))]);
  const { body } = await ask(converse, "Which party is the senator from Vermont in?");
  assert.doesNotMatch(body.answer_markdown, /Republican/);
  assert.match(body.answer_markdown, /Sanders/);
});

test("the governor tool answers a governor party question in another state than the page", async () => {
  const converse = model([tool("get_state_executives", { state: "VT" }), text(json("Phil Scott is a Republican."))]);
  const { body } = await ask(converse, "What party is the governor of Vermont?", { context: { state: "KY" } });
  assert.match(body.answer_markdown, /Republican/);
  assert.match(body.answer_markdown, /Scott/);
});

test("a state page shows its governor from the records, with the source and check date", () => {
  const page = readFileSync("src/app/states/[state]/page.tsx", "utf8");
  assert.match(page, /governorOf\(code\)/);
  assert.match(page, /hasGovernorRecord\(governor\)/);
  assert.match(page, /id="governor"/);
  assert.match(page, /National Governors Association/);
});

test("a senator question sent to the governor tool is answered from the senators' records", async () => {
  const converse = model([
    tool("get_state_executives", { state: "VT" }),
    text(json("The senator from Vermont is a Republican, like Governor Phil Scott.")),
  ]);
  const { body } = await ask(converse, "Which party is the senator from Vermont in?");
  assert.doesNotMatch(body.answer_markdown, /Republican/);
  assert.match(body.answer_markdown, /Sanders/);
  assert.match(body.answer_markdown, /Independent/);
  assert.equal(body.refused, false);
});

test("the backstop does not invent a lookup for offices without records", async () => {
  const converse = model([tool("get_state_executives", { state: "KY", office: "mayor" }), text(json("The mayor is a Democrat."))]);
  const { body } = await ask(converse, "Which party does the mayor of Lexington belong to?");
  assert.equal(body.answer_markdown, NO_PARTY_RECORD_MARKDOWN);
});
