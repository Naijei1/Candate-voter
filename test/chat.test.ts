import assert, { deepEqual, equal, match } from "node:assert/strict"; import test from "node:test"; import React from "react";
import { renderToStaticMarkup } from "react-dom/server"; import { MarkdownAnswer } from "../src/components/chat";
import { executeChatTool, indexedPerson, parseChatRequest, postChat, withoutVoteAdvice, type ChatDeps } from "../src/lib/chat";
import { citationLink, parseChatSuccess, parseMarkdown, resolveEntities, type Candidate, type ChatAnswer, type ConverseFn, type ConverseResponse } from "../src/lib/model";
import { MemoryVoterRepository, createRateLimiter } from "../src/lib/store"; import { POST } from "../src/app/api/chat/route";

export function scripted(steps: ConverseResponse[]) {
  const seen: Array<{ modelId: string; skipPartisanTopic?: boolean; system: string; messages: string }> = [];
  const converse: ConverseFn = async input => { const step = steps[seen.length]; seen.push({ modelId: input.modelId, skipPartisanTopic: input.skipPartisanTopic, system: input.system, messages: JSON.stringify(input.messages) }); if (!step) throw new Error("unexpected converse call"); return step; };
  return Object.defineProperty(Object.assign(converse, { seen }), "calls", { get: () => seen.length }) as ConverseFn & { seen: typeof seen; readonly calls: number };
}

export function chatFixture(now: Date, siteRoot: string, env: ChatDeps["env"]) { return (repo: MemoryVoterRepository, converse: ConverseFn, extra: Partial<ChatDeps> = {}): ChatDeps => ({ env: { ...env }, now, repository: () => repo, converse, siteRoot, dailyLimiter: { take: () => ({ ok: true }) }, rateLimiter: createRateLimiter({ limit: 20, windowMs: 60_000 }), ...extra }); }
const updatedAt = "2026-10-26T05:00:00.000Z";
export function makeCandidate(
  partial: Pick<Candidate, "candidateId" | "displayName"> & Partial<Candidate>,
): Candidate { return { raceId: "2026-senate-CA", nameAsFiled: null, office: "senate", partyAffiliation: "DEM", fecCandidateId: partial.candidateId, sourceUrl: "https://www.fec.gov/data/candidate/S0CA00123/", sourceLoadedAt: "2026-10-26 04:00:00", updatedAt, ...partial }; }
export function cases<const T>(name: string, rows: readonly T[], run: (row: T) => void | Promise<void>) {
  for (const row of rows) test(`${name} ${JSON.stringify(row)}`, () => run(row));
}
type ChatPayload = ChatAnswer & { threadId: string };
const now = new Date("2026-10-26T12:00:00.000Z");
const ROOT = "https://voter.example";
function candidate(partial: Parameters<typeof makeCandidate>[0]): Candidate { return makeCandidate({ nameAsFiled: partial.displayName, sourceUrl: `https://www.fec.gov/data/candidate/${partial.candidateId}/`, ...partial }); }
const chatDeps = chatFixture(now, ROOT, { CANDATE_CHAT_ENABLED: "true", CANDATE_API_KEY: "server-only-key" });
function post(body: unknown, headers: Record<string, string> = {}): Request { return new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }); }
function toolUse(name: string, input: Record<string, unknown>): ConverseResponse { return { stopReason: "tool_use", message: { role: "assistant", content: [{ toolUse: { toolUseId: "tool-1", name, input } }] } }; }
const malformed = ["nope", [], {}, { message: "  " }, { message: "a".repeat(2001) },
  ...[{ cycle:"2026" }, { cycle:2026.5 }, { raceId:"bad id" }, { candidateId:"" }, { threadId:"has space" }, { state:"Kentucky" }, { zip:"4020" }]
    .map(fields => ({ message:"hello", ...fields }))];
cases("chat rejects malformed input", malformed, async body => {
  const model = scripted([]), response = await postChat(post(body), chatDeps(new MemoryVoterRepository(), model));
  equal(response.status, 400); equal((await response.json()).error, "bad_request"); equal(model.calls, 0);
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
  const finance = await ask("Who raised the most money in the Kentucky Senate race?"); match(finance.answer_markdown,/Andy Barr.*12,476,747.89.*2026-10-14.*committee report/); const vague = await ask("Compare the candidates on healthcare"); equal(vague.outcome,"needs_clarification"); assert.ok(vague.suggestions.length); deepEqual(vague.suggestions, ["Who filed for U.S. Senate in Ohio on health care?", "Who filed for U.S. House in Texas on health care?"]);
  for (const result of [await ask("Compare Andy Barr and Charles Booker on healthcare"),await ask("Compare them on healthcare",{history:[{role:"user",text:question}]})]) {
    assert.ok(result.answer_markdown.includes("/races/2026-senate-KY/compare")); match(result.answer_markdown,/Andy Barr/); match(result.answer_markdown,/Charles Booker/); assert.doesNotMatch(result.answer_markdown,/Open seat|support a comparison on this issue/);
  }
  match((await ask("What party is Andy Barr?")).answer_markdown,/Republican/); match((await ask("Who is running for U.S. Senate in Texas in 2026?")).answer_markdown,/Warren Kenneth Paxton/); equal(converse.calls,0);
});
test("citations stay in-app for THE VOTE paths and open FEC in a new tab", () => {
  deepEqual(citationLink("/races/2026-senate-AK"), { href: "/races/2026-senate-AK", external: false }); deepEqual( citationLink("https://voter.naijei.com/voter/candidates/H0AK00123", { origin: "https://voter.naijei.com", basePath: "/voter" }), { href: "/candidates/H0AK00123", external: false } );
  const fec = citationLink("https://www.fec.gov/data/elections/senate/AK/2026/"); equal(fec?.external, true); equal(citationLink("javascript:alert(1)"), null); equal(citationLink("https://main.d253xhq1uabld3.amplifyapp.com/sources")?.href, "/sources");
  for (const url of ["https://example.com/races/example", "https://fec.gov.evil.com/data", "data:text/html,bad", "javascript:alert(1)", "/\\evil.com"]) { equal(citationLink(url), null); deepEqual(parseMarkdown(`[Read more](${url})`), parseMarkdown("Read more")); }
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
  equal(model.seen[0].modelId, "us.anthropic.claude-haiku-4-5-20251001-v1:0");
  match(model.seen[1].messages,/toolResult.*06.*S1/); equal(result.sources.length,1); assert.ok(result.answer_markdown.includes(result.sources[0].url)); assert.doesNotMatch(result.answer_markdown,/S99/);
});
cases("off-topic requests stop before Converse", ["Write Python code", "Give me a cookie recipe"], async message => { const model = scripted([]); const response = await postChat(post({message}), chatDeps(new MemoryVoterRepository(),model)); equal((await response.json()).outcome,"out_of_scope"); equal(model.calls,0); });

test("citation badges follow the returned source order for links and raw markers", () => {
  const sources = ["/states", "/ask"].map(url => ({ url, title: url, as_of: "" }));
  const html = renderToStaticMarkup(React.createElement(MarkdownAnswer, { markdown: "[Ask](/ask) and [S1] and [S9]", sources }));
  match(html, /href="\/ask"[^>]*>\[S2\]/);
  match(html, /href="\/states"[^>]*>\[S1\]/);
  match(html, /and \[S9\]<\/span>/);
});

test("chat route rejects malformed input", async () => equal((await POST(post([]))).status, 400));
