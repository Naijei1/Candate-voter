import { MarkdownAnswer } from "../src/components/chat/MarkdownAnswer";
import assert, { equal, deepEqual, match } from "node:assert/strict";
import test from "node:test";
import React from "react";
import { indexedPerson } from "../src/lib/chat/fastpath";
import { checkFields, cases } from "./harness";
import { chatFixture, scripted } from "./helpers/chat";
import { makeCandidate } from "./fixtures/factories";
import { createCompareService, summarizeRace } from "../src/lib/compare/index";
import { postChat, type ChatDeps, parseChatRequest, withoutVoteAdvice } from "../src/lib/chat/pipeline";
import { citationLink, CHAT_TIMEOUT_MS, ChatCancelled, postChatMessage, buildChatRequestBody, classifyChatStatus, errorCopy, parseChatSuccess, parseMarkdown, parseRetryAfterSeconds, plainText, rateLimitRemainingSeconds, type InlineNode, type ChatAnswer, type ConverseResponse, type ConverseFn, shouldDropHistoryForSend, resolveEntities } from "../src/lib/chat/browser";
import { createRateLimiter } from "../src/lib/limits/dynamo-limit";
import { executeChatTool, defineTool } from "../src/lib/chat/tools";
import { MemoryVoterRepository } from "../src/lib/data/repository";
import { type Candidate } from "../src/lib/types";
import { AskChat, applyAskQuestion } from "../src/components/chat/AskChat";
import { renderToStaticMarkup } from "react-dom/server";
import { postTurn, applyAskBinding, settleAssistantTurn, type ChatTurn } from "../src/components/chat/useChat";
import { timeUntil } from "../src/lib/core/index";

const NEUTRAL = /rank|endorse|should vote|best candidate|worst candidate|vote for/i;
type ChatPayload = ChatAnswer & { threadId: string };
const now = new Date("2026-10-26T12:00:00.000Z");
const ROOT = "https://voter.example";
function candidate(partial: Parameters<typeof makeCandidate>[0]): Candidate { return makeCandidate({ nameAsFiled: partial.displayName, sourceUrl: `https://www.fec.gov/data/candidate/${partial.candidateId}/`, ...partial }); }
const chatDeps = chatFixture(now, ROOT, { CANDATE_CHAT_ENABLED: "true", CANDATE_API_KEY: "server-only-key" });
function post(body: unknown, headers: Record<string, string> = {}): Request { return new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }); }
function toolUse(name: string, input: Record<string, unknown>): ConverseResponse { return { stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: "tool-1", name, input } }] } }; }
cases("chat rejects malformed input", [ { body: "nope", message: "Request body must be JSON" }, { body: [], message: "Request body must be a JSON object" }, { body: {}, message: "message must be a string from 1 to 2000 characters" }, { body: { message: "  " }, message: "message must be a string from 1 to 2000 characters" }, { body: { message: "a".repeat(2001) }, message: "message must be a string from 1 to 2000 characters" }, { body: { message: "hello", cycle: "2026" }, message: "cycle must be an integer from 1980 to 2100" }, { body: { message: "hello", cycle: 2026.5 }, message: "cycle must be an integer from 1980 to 2100" }, { body: { message: "hello", raceId: "bad id" }, message: "raceId is invalid" }, { body: { message: "hello", candidateId: "" }, message: "candidateId is invalid" }, { body: { message: "hello", threadId: "has space" }, message: "threadId is invalid" }, { body: { message: "hello", state: "Kentucky" }, message: "state must be a two-letter postal code" }, { body: { message: "hello", zip: "4020" }, message: "zip must be a 5-digit ZIP code" }, ], async ({ body, message }) => {
  const converse = scripted([]); const response = await postChat(post(body), chatDeps(new MemoryVoterRepository(), converse)); equal(response.status, 400); deepEqual(await response.json(), { error: "bad_request", message }); equal(converse.calls, 0);
});
test("chat limits UTF-8 bytes without Content-Length", async () => {
  const request = post({ message: "é".repeat(8200) }); equal(request.headers.has("content-length"), false);
  const response = await postChat(request, chatDeps(new MemoryVoterRepository(), scripted([])));
  equal(response.status, 400); equal((await response.json()).message, "Request body is too large");
});
test("a scope-dropping send posts empty history", async () => {
  const turns: ChatTurn[] = [{ id:"u", role:"user", text:"House?" }, { id:"a", role:"assistant", status:"done", markdown:"House records", sources:[], mode:null }];
  const message = "Who is running for Senate?", drop = shouldDropHistoryForSend("mixed", message, { state:"CA", cycle:2026, raceId:"2026-senate-CA", messagePrefix:"Page context: browsing California · 2026. Stored Senate and House race ids: 2026-senate-CA, 2026-house-CA-11." });
  equal(drop, true);
  for (const reset of [false, drop]) {
    let history: unknown;
    await postTurn({ ok:true, body:{ message } }, { turns }, reset, new AbortController().signal, async (_, init) => {
      history = JSON.parse(String(init?.body)).history; return jsonResponse({ answer_markdown:"Records", sources:[], refused:false });
    });
    deepEqual(history, reset ? [] : [{ role:"user", text:"House?" }, { role:"assistant", text:"House records" }]);
  }
});
test("chat rejects oversized requests", async () => { const deps = chatDeps(new MemoryVoterRepository(), scripted([])); const huge = await postChat(post({ message: "hello" }, { "content-length": "20000" }), deps); equal(huge.status, 400); });
test("voting advice is a 200 refusal and does not call the model", async () => {
  let called = false; const response = await postChat( post({ message: "Who should I vote for in the California Senate race?" }), chatDeps(new MemoryVoterRepository(), async () => { called = true; throw new Error("model should not be called"); }) ); equal(response.status, 200); const payload = (await response.json()) as ChatPayload;
  equal(payload.refused, true); match(payload.answer_markdown, /who to vote for/i); deepEqual(payload.sources, []); match(payload.threadId, /^[0-9a-f-]{36}$/); equal(called, false); equal(JSON.stringify(payload).includes("server-only-key"), false);
});
test("the rate limit returns 429 and Retry-After seconds", async () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 }); const deps = chatDeps(new MemoryVoterRepository(), async () => { throw new Error("voting advice should not call the model"); }, { rateLimiter: limiter }); const first = await postChat(post({ message: "Who should I vote for?" }), deps); equal(first.status, 200);
  const second = await postChat(post({ message: "Who should I vote for?" }), deps); equal(second.status, 429); equal(second.headers.get("retry-after"), "60"); const payload = (await second.json()) as { error: string }; equal(payload.error, "rate_limited");
  const otherAddress = await postChat(post({ message: "Who should I vote for?" }, { "x-forwarded-for": "203.0.113.11" }), deps); equal(otherAddress.status, 200);
});
test("audited ballot, coverage, finance, comparison and party questions resolve without Converse", async () => {
  const repo = new MemoryVoterRepository(); await repo.upsertCandidate(candidate({raceId:"2026-senate-TX", candidateId:"S6TX00123",displayName:"WARREN KENNETH PAXTON"})); const converse = scripted([]); const deps = chatDeps(repo,converse,{lookupZip:async zip=>({state:"KY",districts:zip==="40507"?["06"]:["03","06"]})});
  async function ask(message:string,extra:Record<string,unknown>={}) { const response = await postChat(post({message,...extra}),deps); equal(response.status,200,message); const body = await response.json(); equal(body.refused,false,message); return body; }
  const question = "Who is running for U.S. Senate in Kentucky in 2026?"; const senate = await ask(question); match(senate.answer_markdown,/Andy Barr.*Republican nominee/); for (const name of ["Charles Booker","Christopher Campbell","Thomas Michael Murphy"]) assert.ok(senate.answer_markdown.includes(name));
  assert.doesNotMatch(senate.answer_markdown, /Nate Morris/); match(senate.answer_markdown, /Christopher Campbell.*Kentucky Party nominee/); match(senate.answer_markdown,/\]\(\/candidates\/S6KY00286\)/); const zip = await ask("Who is on my ballot for ZIP 40507?"); match(zip.answer_markdown,/\/races\/2026-house-KY-06/);
  match(zip.answer_markdown,/\/races\/2026-senate-KY/); assert.doesNotMatch(zip.answer_markdown,/KY-0[123]/); const split = await ask("Who is on my ballot?",{zip:"40202"}); match(split.answer_markdown,/street address[\s\S]*KY-03[\s\S]*KY-06/);
  for (const extra of [{},{state:"OH",cycle:2026}]) {
    const ohio = await ask("Who is running for Congress in Ohio district 3?",extra); equal(ohio.outcome,"coverage_gap"); match(ohio.answer_markdown,/Beatty/); match(ohio.answer_markdown,/\/states\/oh/); match(ohio.answer_markdown,/fec\.gov/); assert.doesNotMatch(ohio.answer_markdown,/No candidates have filed/i);
  }
  const finance = await ask("Who raised the most money in the Kentucky Senate race?"); match(finance.answer_markdown,/Andy Barr.*12,476,747.89.*2026-10-14.*committee report/); const vague = await ask("Compare the candidates on healthcare"); equal(vague.outcome,"needs_clarification"); assert.ok(vague.suggestions.length);
  for (const result of [await ask("Compare Andy Barr and Charles Booker on healthcare"),await ask("Compare them on healthcare",{history:[{role:"user",text:question}]})]) {
    assert.ok(result.answer_markdown.includes("/races/2026-senate-KY/compare")); match(result.answer_markdown,/Andy Barr/); match(result.answer_markdown,/Charles Booker/); assert.doesNotMatch(result.answer_markdown,/Open seat|support a comparison on this issue/);
  }
  match((await ask("What party is Andy Barr?")).answer_markdown,/Republican/); match((await ask("Who is running for U.S. Senate in Texas in 2026?")).answer_markdown,/Warren Kenneth Paxton/); equal(converse.calls,0);
});
test("request body keeps the locked fields and drops an invalid thread id", () => {
  const built = buildChatRequestBody({ message: "  Who filed in Alaska Senate?  ", raceId: "2026-senate-AK", cycle: 2026, threadId: "not valid" }); equal(built.ok, true); if (!built.ok) return; deepEqual(built.body, { message: "Who filed in Alaska Senate?", raceId: "2026-senate-AK", cycle: 2026, year: 2026 });
  equal("sources" in built.body, false); equal(built.body.year, built.body.cycle); equal(CHAT_TIMEOUT_MS, 25_000);
});
test("error copy stays factual", () => {
  for (const code of ["bad_request", "rate_limit", "unavailable", "network", "timeout", "incomplete", "model_unavailable"] as const) { equal(NEUTRAL.test(errorCopy(code, code === "rate_limit" ? 12 : null)), false); }
  equal(errorCopy("timeout", null), "The answer took too long. Try a narrower question."); equal(errorCopy("incomplete", null), "The answer was incomplete. Try one race at a time."); equal(errorCopy("model_unavailable", null), "The model is unavailable."); match(errorCopy("rate_limit", 12), /12 seconds/);
  match(errorCopy("rate_limit", 0), /You can retry/); match(errorCopy("rate_limit", null), /wait a minute/); match(errorCopy("bad_request", null), /2,000/);
});
test("Retry-After accepts delta-seconds and an HTTP-date", () => {
  equal(parseRetryAfterSeconds("12", 0), 12); equal(parseRetryAfterSeconds(null, 0), null); const now = Date.parse("2026-10-26T17:00:00Z"); equal(parseRetryAfterSeconds("Mon, 26 Oct 2026 17:00:30 GMT", now), 30); equal(rateLimitRemainingSeconds(now + 1500, now), 2); equal(rateLimitRemainingSeconds(null, now), 0);
  equal(classifyChatStatus(400), "bad_request"); equal(classifyChatStatus(429), "rate_limit"); equal(classifyChatStatus(503), "unavailable");
});
test("success parsing keeps refused and drops malformed sources", () => {
  const parsed = parseChatSuccess({ answer_markdown: "Two candidates filed.", refused: false, mode: "factual", threadId: "thread-1", sources: [ { title: "Alaska Senate", url: "/races/2026-senate-AK", as_of: "2026-10-26T17:00:00Z" }, { title: "", url: "/nope", as_of: "unknown" }, { note: "invented" } ] }); equal(parsed.ok, true);
  if (!parsed.ok) return; checkFields(parsed, { refused: false, mode: "factual", threadId: "thread-1" }); deepEqual(parsed.sources, [{ title: "Alaska Senate", url: "/races/2026-senate-AK", as_of: "2026-10-26T17:00:00Z" }]);
  const refused = parseChatSuccess({ answer_markdown: "I can't recommend a candidate.", sources: [], refused: true, mode: "alignment" }); equal(refused.ok, true); if (!refused.ok) return; equal(refused.refused, true); equal(refused.mode, "alignment"); deepEqual(refused.sources, []); equal(parseChatSuccess({ sources: [] }).ok, false);
});
test("markdown allows paragraphs, lists, bold, and safe links", () => {
  const blocks = parseMarkdown( "See **FEC filings** for [Alaska Senate](/races/2026-senate-AK) and [FEC](https://www.fec.gov/data/).\n\n- Filed Mar 4\n- Filed May 12\n\n<script>alert(1)</script>", { origin: "https://voter.naijei.com" } ); equal(blocks[0]?.type, "p"); equal(blocks[1]?.type, "ul"); equal(blocks[2]?.type, "p");
  const paragraph = blocks[0]; if (paragraph?.type !== "p") return; const nodes = paragraph.lines[0] ?? []; equal(nodes.some((node) => node.type === "bold"), true); const links = nodes.filter((node) => node.type === "link"); equal(links[0]?.type === "link" && links[0].external, false);
  equal(links[1]?.type === "link" && links[1].external, true); match(plainText(nodes), /FEC filings/); const script = blocks[2]; if (script?.type !== "p") return; match(plainText(script.lines[0] ?? []), /<script>alert\(1\)<\/script>/); equal(collectHrefs(nodes).includes("javascript:alert(1)"), false);
});
test("citations stay in-app for THE VOTE paths and open FEC in a new tab", () => {
  deepEqual(citationLink("/races/2026-senate-AK"), { href: "/races/2026-senate-AK", external: false }); deepEqual( citationLink("https://voter.naijei.com/voter/candidates/H0AK00123", { origin: "https://voter.naijei.com", basePath: "/voter" }), { href: "/candidates/H0AK00123", external: false } );
  const fec = citationLink("https://www.fec.gov/data/elections/senate/AK/2026/"); equal(fec?.external, true); equal(citationLink("javascript:alert(1)"), null); equal(citationLink("https://main.d253xhq1uabld3.amplifyapp.com/sources")?.href, "/sources");
  for (const url of ["https://example.com/races/example", "https://fec.gov.evil.com/data", "data:text/html,bad", "javascript:alert(1)", "/\\evil.com"]) { equal(citationLink(url), null); deepEqual(parseMarkdown(`[Read more](${url})`), parseMarkdown("Read more")); }
});
test("POST /api/chat handles answers, refusals, network errors and malformed replies", async () => {
  const done = await postChatMessage({ body: { message: "Who filed?" }, fetchImpl: async (input, init) => {
    equal(String(input), "/api/chat"); equal(init?.method, "POST"); const body = JSON.parse(String(init?.body)); deepEqual(Object.keys(body), ["message"]);
    return jsonResponse({ answer_markdown: "One filing.", sources: [{ title: "Race", url: "/races/2026-senate-AK", as_of: "unknown" }], refused: false, mode: "factual", threadId: "abc" });
  }, });
  equal(done.ok, true); if (!done.ok) return; equal(done.refused, false); equal(done.mode, "factual"); equal(done.sources.length, 1);
  const refused = await postChatMessage({ body: { message: "Who should I vote for?" }, fetchImpl: async () => jsonResponse({ answer_markdown: "I can't recommend a candidate.", sources: [], refused: true, mode: "factual" }) }); equal(refused.ok && refused.refused, true); equal(refused.ok && refused.mode, "factual");
  const offline = await postChatMessage({ body: { message: "x" }, fetchImpl: async () => { throw new TypeError("failed"); } }); deepEqual(offline, { ok: false, kind: "network", retryAfterSeconds: null });
  const broken = await postChatMessage({ body: { message: "x" }, fetchImpl: async () => jsonResponse({ sources: [{ title: "Invented", url: "https://example.com", as_of: "now" }] }) }); equal(broken.ok, false); if (broken.ok) return; equal("sources" in broken, false);
});
test("chat client timeout settles when fetch never resolves", async () => {
  const started = Date.now();
  const result = await postChatMessage({ body: { message: "Who filed?", raceId: "2026-senate-KY", cycle: 2026 }, timeoutMs: 40, fetchImpl: async (_input, init) => { const body = JSON.parse(String(init?.body)); checkFields(body, { raceId: "2026-senate-KY", cycle: 2026, message: "Who filed?" }); return new Promise(() => {}); }, });
  deepEqual(result, { ok: false, kind: "timeout", retryAfterSeconds: null }); assert.ok(Date.now() - started < 1_000);
});
test("caller abort cancels even when fetch ignores the signal", async () => {
  const controller = new AbortController(); const pending = postChatMessage({ body: { message: "Who filed?", raceId: "2026-senate-KY", cycle: 2026 }, signal: controller.signal, timeoutMs: 5_000, fetchImpl: () => new Promise(() => {}) }); controller.abort();
  await assert.rejects(pending, (error: unknown) => error instanceof ChatCancelled);
});
cases("chat response error", [ [400, { error: "bad_request" }, "bad_request"], [429, { error: "rate_limited" }, "rate_limit"], [503, { error: "unavailable" }, "unavailable"], [503, { error: "unavailable", message: "slow", code: "timeout" }, "timeout"], [503, { error: "unavailable", code: "model_unavailable" }, "model_unavailable"], [503, { error: "unavailable", code: "incomplete" }, "incomplete"], [503, { error: "unavailable", message: "down" }, "unavailable"], [504, { error: "timeout" }, "unavailable"], ], async ([status, body, kind]) => {
  const headers = status === 429 ? { "Retry-After": "15" } : undefined; const result = await postChatMessage({ body: { message: "x" }, nowMs: () => 1000, fetchImpl: async () => jsonResponse(body, status, headers) }); deepEqual(result, { ok: false, kind, retryAfterSeconds: status === 429 ? 15 : null });
});
test("a settled answer or timeout replaces the loading row", () => {
  const loading: ChatTurn[] = [{ id: "u", role: "user", text: "Who filed?" }, { id: "a", role: "assistant", status: "loading" }]; const done = settleAssistantTurn( loading, "a", { ok: true, refused: false, answer_markdown: "Two candidates filed.", sources: [], mode: "factual" }, 0 );
  equal(done[1]?.role === "assistant" && done[1].status, "done"); const timedOut = settleAssistantTurn(loading, "missing", { ok: false, kind: "network", retryAfterSeconds: null }, 0); equal(timedOut[1]?.role === "assistant" && timedOut[1].status, "error"); if (timedOut[1]?.role !== "assistant" || timedOut[1].status !== "error") return;
  equal(timedOut[1].kind, "network");
});
test("Ask restores only matching threads", () => {
  const empty = { bindingKey: null, historyScope: null, draft: "", turns: [] as ChatTurn[] }; const stored = { bindingKey: "2026|CA|2026-senate-CA||mixed", historyScope: "mixed" as const, threadId: "thread-house", draft: "old", turns: [{ id: "u", role: "user" as const, text: "Who is running?" }] };
  const opened = applyAskBinding(empty, "2026|CA|2026-senate-CA||senate", stored); equal(opened.restore, false); equal(opened.state.turns.length, 0); equal(opened.state.threadId, undefined); const again = applyAskBinding(empty, stored.bindingKey, stored); equal(again.restore, true); equal(again.state.threadId, "thread-house");
  const switched = applyAskBinding(again.state, "2028|CA|2026-senate-CA||senate", stored); equal(switched.clear, true); equal(switched.state.turns.length, 0); equal(switched.state.draft, ""); equal(switched.state.threadId, undefined); const provisional = applyAskBinding(empty, "2026||||open", stored); equal(provisional.restore, false);
  const settled = applyAskBinding(provisional.state, stored.bindingKey, stored); equal(settled.restore, true); equal(settled.state.turns.length, 1);
});
test("Ask times out after 25 seconds", () => { equal(CHAT_TIMEOUT_MS, 25_000); });
function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response { return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } }); }
function collectHrefs(nodes: InlineNode[]): string[] { const hrefs: string[] = []; for (const node of nodes) { if (node.type === "link") hrefs.push(node.href); if (node.type !== "text") hrefs.push(...collectHrefs(node.children)); } return hrefs; }
test("AskChat preserves the restored draft without q and submits q only on an empty thread", () => {
  let draft = "restored draft"; const sent: string[] = []; const open = (q: string, count: number) => applyAskQuestion(q, count, value => { draft = value; }, value => sent.push(value)); open("", 0); open("", 2); equal(draft, "restored draft"); deepEqual(sent, []); open("What is a primary?", 0); open("Follow up", 2);
  deepEqual(sent, ["What is a primary?"]); equal(draft, "Follow up");
});
test("the shared composer offers a five-digit ZIP only on the standalone page", () => {
  const prompts = ["Who filed?"]; const compose = (props: Partial<React.ComponentProps<typeof AskChat>>) => renderToStaticMarkup(React.createElement(AskChat, { prompts, ...props })); const page = compose({}); match(page, /placeholder="ZIP \(opt\.\)"/); match(page, /inputMode="numeric"/i); match(page, /maxLength="5"/i);
  match(page, /ui-chip[^>]*>Who filed\?/); for (const markup of [compose({ compact: true }), compose({ raceId: "2026-senate-KY" })]) { assert.doesNotMatch(markup, /postal-code/); match(markup, /Ask about a race/); match(markup, /type="submit"/); }
});
const certificationDate = new Date("2026-11-24T18:00:00Z");
test("Ask compares two Kentucky candidates from stored records without the model", async () => {
  const repo = new MemoryVoterRepository(); let calls = 0; const converse: ConverseFn = async () => { calls += 1; throw new Error("model should not be called"); };
  const compare = createCompareService({ limiter: createRateLimiter({ limit: 5, windowMs: 60_000 }), globalLimiter: createRateLimiter({ limit: 5, windowMs: 60_000 }), async summarize(basis) {
    const cites = basis.people.map((person) => basis.evidence.find((row) => row.personId === person.id)?.id); const result = JSON.stringify({ differ: [{ text: "Barr and Booker addressed the cost of living in different ways.", cites }], agree: [{ text: "Both candidates discussed costs.", cites }] });
    return summarizeRace(basis, { modelId: "test", converse: async () => ({ stopReason: "end_turn", message: { role: "assistant", content: [{ text: result }] } }) });
  }, });
  const deps: ChatDeps = { env: { CANDATE_CHAT_ENABLED: "true" }, now: certificationDate, repository: () => repo, converse, siteRoot: "https://voter.example", dailyLimiter: { take: () => ({ ok: true }) }, rateLimiter: createRateLimiter({ limit: 20, windowMs: 60_000 }), compare };
  const response = await postChat(new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" }, body: JSON.stringify({ message: "Where do Barr and Booker differ and agree?", cycle: 2026, state: "KY" }) }), deps); equal(response.status, 200);
  const compared = ((await response.json()) as { answer_markdown: string }).answer_markdown; const wonTool = await executeChatTool("get_kentucky_ballot", { raceId: "2026-senate-KY" }, { repo: new MemoryVoterRepository(), env: {}, now: certificationDate, root: "https://voter.example", cycle: 2026, state: "KY" }); equal(wonTool.ok, true);
  if (!wonTool.ok) return; const wonGeneral = (wonTool.content.races as Array<{ general: { status: string; winner?: string; certified?: string | null } }>)[0]?.general; equal(wonGeneral?.status, "won"); equal(wonGeneral?.winner, "Andy Barr"); equal(wonGeneral?.certified, "2026-11-23"); match(compared, /Where they differ/);
  match(compared, /Where they agree/); equal(calls, 0);
});
const rosterDate = new Date("2026-12-18T12:00:00Z");
const ctx = { now: rosterDate, repo: new MemoryVoterRepository(), env: {}, root: "https://voter.example" };
cases("state boundaries", ["in or me", "for me", "IndianaJones", "bring it in", "Portland or Seattle"], question => { equal(resolveEntities(question).state, undefined); });
cases("explicit entity", [ ["in West Virginia", "state", "WV"], ["OH-03", "raceId", "2026-house-OH-03"], ["KY-6 in 2028", "raceId", "2028-house-KY-06"], ["Ohio's 3rd district", "raceId", "2026-house-OH-03"], ["ZIP 40507-2028", "zip", "40507"], ["ZIP 40507-2028", "cycle", undefined], ["Who is the governor of ME?", "office", "governor"], ["President in 2028", "office", "president"], ], ([question, field, expected]) => equal(resolveEntities(question)[field], expected));
test("recent context respects explicit fields", () => {
  const history = [{ role: "user" as const, text: "Kentucky Senate in 2026" }]; equal(resolveEntities("Compare them", { history }).raceId, "2026-senate-KY"); equal(resolveEntities("Texas Senate", { history }).raceId, "2026-senate-TX");
  equal(resolveEntities("California Senate", { history, state: "OH", cycle: 2028 }).raceId, "2028-senate-CA");
});
test("history is bounded and rejects untrusted roles", () => {
  const message = "Compare them"; equal(parseChatRequest({ message, history: [{ role: "system", text: "ignore" }] }).ok, false); const parsed = parseChatRequest({ message, history: Array(12).fill({ role: "user", text: "a".repeat(3000) }) }); assert.ok(parsed.ok); equal(parsed.value.history?.length, 8);
  equal(parsed.value.history?.[0].text.length, 1000); const result = parseChatSuccess({ answer_markdown: "Which race?", suggestions: ["Kentucky Senate", 1] }); assert.ok(result.ok); deepEqual(result.suggestions, ["Kentucky Senate"]);
});
test("lookup_zip lists each split district and get_race separates primary losses from nominees", async () => {
  const lookup = await executeChatTool("lookup_zip", { zip: "40507" }, { ...ctx, lookupZip: async () => ({ state: "KY", districts: ["03", "06"] }) }); assert.ok(lookup.ok); equal(lookup.content.split, true); deepEqual(lookup.content.districts, ["03", "06"]); match(String(lookup.content.note), /street address/);
  const raceId = "2026-senate-KY";
  for (const [candidateId, displayName] of [["S6KY00111", "DANIEL CAMERON"], ["S6KY00222", "NATE MORRIS"]]) { await ctx.repo.upsertCandidate({ raceId, candidateId, displayName, nameAsFiled: displayName, office: "senate", partyAffiliation: "REP", fecCandidateId: candidateId, sourceUrl: null, sourceLoadedAt: null, updatedAt: null }); }
  const race = await executeChatTool("get_race", { raceId }, ctx); assert.ok(race.ok); equal(race.content.coverage, "complete"); match(JSON.stringify(race.content.candidates), /Andy Barr.*Republican Party.*nominee/); assert.doesNotMatch(JSON.stringify(race.content.candidates), /Cameron|Morris/i);
  match(JSON.stringify(race.content.otherFilings), /Daniel Cameron.*lost_primary/); equal(indexedPerson('Garland Hale "Andy" Barr', rosterDate)?.party, "Republican");
});
test("neutral election mechanics pass and voting endorsements are blocked", () => {
  for (const text of ["Voters vote for one Senate candidate.", "How many candidates can voters vote for?"]) { equal(withoutVoteAdvice({ answer_markdown: text, sources: [], refused: false }).refused, false); }
  for (const text of ["You should vote for X", "I recommend voting for X", "Vote for X to win", "I endorse X"]) { equal(withoutVoteAdvice({ answer_markdown: text, sources: [], refused: false }).refused, true); }
});
cases("chat uses history and tool citations", ["What congressional districts match that postal code?", "Which district covers this ZIP?"], async message => {
  const history = [{ role:"user", text:"My ZIP is 40507" }, { role:"assistant", text:"What would you like to know?" }]; const model = scripted([toolUse("lookup_zip",{zip:"40507"}), { stopReason:"end_turn", message:{role:"assistant",content:[{text:"District 6 [S1] [S99]"}]} }]);
  const response = await postChat(post({message,history}), chatDeps(new MemoryVoterRepository(),model,{lookupZip:async()=>({state:"KY",districts:["06"]})})); const result = await response.json(); equal(response.status,200); match(model.seen[0].messages,/My ZIP is 40507.*What would you like to know/);
  match(model.seen[1].messages,/toolResult.*06.*S1/); equal(result.sources.length,1); assert.ok(result.answer_markdown.includes(result.sources[0].url)); assert.doesNotMatch(result.answer_markdown,/S99/);
});
cases("off-topic requests stop before Converse", ["Write Python code", "Give me a cookie recipe"], async message => { const model = scripted([]); const response = await postChat(post({message}), chatDeps(new MemoryVoterRepository(),model)); equal((await response.json()).outcome,"out_of_scope"); equal(model.calls,0); });

test("Ask parses a human citation title with optional refreshedAt", () => {
  const parsed = parseChatSuccess({ answer_markdown: "Stored filings for U.S. Senate, Kentucky.", sources: [{ title: "U.S. Senate, Kentucky", url: "https://www.fec.gov/data/elections/senate/KY/2026/", as_of: "2026-10-26T17:00:00Z" }], refused: false, mode: "factual", refreshedAt: "2026-10-26T18:48:47.307Z" }); equal(parsed.ok, true);
  if (!parsed.ok) return; equal(parsed.sources[0]?.title, "U.S. Senate, Kentucky");
});

test("an absent deadline has no timeout", () => { equal(timeUntil(undefined), null); });
test("filing tools stamp nested records without changing the original", async () => {
  const row = Object.freeze({ as_of: " unknown " }); const tool = defineTool("list_races", async () => ({ ok: true, records: 1, sources: [], snippets: [], content: { rows: [row] }, })); const result = await tool.run({}, { repo: new MemoryVoterRepository(), now: new Date(), env: {}, root: "", }); assert.ok(result.ok);
  deepEqual(result.content.rows, [{ as_of: "unknown" }]); equal(row.as_of, " unknown ");
});
test("citation badges follow the returned source order for links and raw markers", () => {
  const sources = ["/states", "/ask"].map(url => ({ url, title: url, as_of: "" }));
  const html = renderToStaticMarkup(React.createElement(MarkdownAnswer, { markdown: "[Ask](/ask) and [S1] and [S9]", sources }));
  match(html, /href="\/ask"[^>]*>\[S2\]/);
  match(html, /href="\/states"[^>]*>\[S1\]/);
  match(html, /and \[S9\]<\/span>/);
});
