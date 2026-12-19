import { makeRace } from "./fixtures/factories";
import assert from "node:assert/strict";
import test from "node:test";
import { fromCandidateItem, toCandidateItem } from "../src/lib/data/mappers";
import { presentCandidate } from "../src/lib/data/view";
import { parseMarkdown, buildChatRequestBody, parseChatSuccess, parseRetryAfterSeconds, type ChatContextInput } from "../src/lib/chat/ui";
import { applyPagePrefix, askHistoryKey, askHistoryScope, shouldDropHistoryForSend, limitAnswerToRaceScope, narrowAskContext } from "../src/lib/chat/scope";
import { askIntro } from "../src/lib/chat/state-copy";
import type { Candidate, Race } from "../src/lib/types";

function race(partial: Pick<Race, "raceId" | "office" | "title"> & Partial<Race>): Race { return makeRace({ cycle: 2026, sourceUrl: "https://www.fec.gov/data/candidates/", updatedAt: "2026-10-01T00:00:00.000Z", ...partial }); }

const california = {
  cycle: 2026, state: "CA", raceId: "2026-senate-CA",
  messagePrefix: "Page context: browsing California · 2026. Stored Senate and House race ids: 2026-senate-CA, 2026-house-CA-11, 2026-house-CA-02.",
};

function payload(message: string, context: ChatContextInput, threadId?: string) {
  const result = buildChatRequestBody({ ...context, message: applyPagePrefix(context.messagePrefix, message), threadId });
  assert.ok(result.ok);
  return result.body;
}

test("ask payload carries real ids, cycle, and the page state", () => {
  const stateBody = payload("Who has filed?", california);
  assert.equal(stateBody.cycle, 2026);
  assert.equal(stateBody.raceId, "2026-senate-CA");
  assert.equal(stateBody.candidateId, undefined);
  assert.equal("mode" in stateBody, false);
  assert.equal(stateBody.state, "CA");
  assert.equal(stateBody.zip, undefined);
  assert.match(stateBody.message, /California/);
  assert.match(stateBody.message, /2026-house-CA-02/);
  assert.match(stateBody.message, /Who has filed\?$/);

  const empty = payload("Anything stored?", { cycle: 2026, state: "WY", messagePrefix: "Page context: browsing Wyoming. Stored Senate and House race ids: none." });
  assert.equal(empty.raceId, undefined);
  assert.equal(empty.cycle, 2026);
  assert.match(empty.message, /none/);

  const year = payload("What is stored?", { cycle: 2026 });
  assert.deepEqual(year, { message: "What is stored?", cycle: 2026, year: 2026 });

  const contest = race({ raceId: "2026-senate-VA", office: "senate", title: "U.S. Senate, Virginia", state: "VA", cycle: 2026 });
  const raceBody = payload("List candidates", { raceId: contest.raceId, cycle: 2026 }, "thread-1");
  assert.deepEqual(raceBody, { message: "List candidates", raceId: "2026-senate-VA", cycle: 2026, year: 2026, threadId: "thread-1" });

  const candidateBody = payload("Show filings", { candidateId: "S0CA00123", raceId: "2026-senate-CA", cycle: 2026 });
  assert.equal(candidateBody.candidateId, "S0CA00123");
  assert.equal(candidateBody.raceId, "2026-senate-CA");
  assert.equal(candidateBody.message, "Show filings");
});

test("a Senate question keeps that race and drops other House districts", () => {
  const ca = california;
  const scoped = narrowAskContext("Who is running for Senate?", { ...ca, zip: "94107" });
  assert.equal(scoped.raceId, "2026-senate-CA");
  assert.equal(scoped.state, "CA");
  assert.equal(scoped.zip, "94107");
  assert.match(scoped.messagePrefix ?? "", /2026-senate-CA/);
  assert.equal((scoped.messagePrefix ?? "").includes("2026-house-CA-02"), false);
  assert.equal((scoped.messagePrefix ?? "").includes("2026-house-CA-11"), false);

  const general = narrowAskContext("Who is running?", ca);
  assert.match(general.messagePrefix ?? "", /2026-house-CA-02/);

  const answer = limitAnswerToRaceScope(
    {
      answer_markdown: "**U.S. Senate**\n\n- **Ada** — Democratic\n\n**U.S. House**\n\n- **Grace** — Democratic — District 2",
      sources: [ { title: "U.S. Senate, California", url: "https://voter.example/races/2026-senate-CA", as_of: "unknown" }, { title: "U.S. House, California District 2", url: "https://voter.example/races/2026-house-CA-02", as_of: "unknown" } ],
      refused: false,
      mode: "factual",
    },
    { message: "Who is running for Senate?", raceId: "2026-senate-CA" },
  );
  assert.match(answer.answer_markdown, /Ada/);
  assert.equal(answer.answer_markdown.includes("Grace"), false);
  assert.equal(answer.answer_markdown.includes("District 2"), false);
  assert.equal(answer.sources.length, 1);
  assert.match(answer.sources[0]?.url ?? "", /senate-CA/);
});

test("Ask history drops when the year, state, race, or Senate scope changes", () => {
  const state = california;
  const senate = { cycle: 2026, raceId: "2026-senate-CA" };
  assert.equal(askHistoryScope(state), "mixed");
  assert.equal(askHistoryScope(senate), "senate");
  assert.notEqual(askHistoryKey(state), askHistoryKey(senate));
  assert.notEqual(askHistoryKey({ cycle: 2026, state: "CA" }), askHistoryKey({ cycle: 2028, state: "CA" }));
  assert.notEqual(askHistoryKey({ cycle: 2026, state: "CA" }), askHistoryKey({ cycle: 2026, state: "TX" }));
  assert.notEqual(askHistoryKey({ cycle: 2026, state: "CA", raceId: "2026-senate-CA" }), askHistoryKey({ cycle: 2026, state: "CA" }));
  assert.equal(shouldDropHistoryForSend("mixed", "Who is running for Senate?", state), true);
  assert.equal(shouldDropHistoryForSend("senate", "Who else filed for Senate?", state), false);
  assert.equal(shouldDropHistoryForSend("mixed", "Who is running?", state), false);
  assert.equal(shouldDropHistoryForSend("senate", "Who filed?", senate), false);
});

test("chat responses keep API markdown and only flag alignment mode", () => {
  const ALIGNMENT_DISCLAIMER = "Viewpoint similarity uses public records only. This is not a voting recommendation.";
  assert.equal(askIntro().includes(ALIGNMENT_DISCLAIMER), false);
  assert.equal(/recommend who to vote/i.test(askIntro()), false);
  const ca = california;
  assert.equal(ca.raceId, "2026-senate-CA");
  assert.equal(ca.cycle, 2026);
  assert.match(applyPagePrefix(ca.messagePrefix, "Who filed?"), /2026-senate-CA/);
  assert.equal(applyPagePrefix("ignore this", "Who filed?"), "Who filed?");

  const alignment = parseChatSuccess({ answer_markdown: "Two stored filers discuss housing in their statements.", sources: [ { title: "U.S. Senate, California", url: "https://www.fec.gov/data/elections/senate/CA/2026/", as_of: "2026-10-26T05:00:00.000Z" } ], refused: false, mode: "alignment", threadId: "thread-9", extra: true });
  assert.ok(alignment.ok);
  assert.equal(alignment?.mode, "alignment");
  assert.equal(alignment?.refused, false);
  assert.match(alignment?.answer_markdown ?? "", /housing/);
  assert.equal(alignment?.sources.length, 1);

  const refused = parseChatSuccess({ answer_markdown: "I can't recommend a candidate.", sources: [], refused: true });
  assert.ok(refused.ok);
  assert.equal(refused?.mode, null);
  assert.equal(refused?.refused, true);
  assert.equal(refused?.answer_markdown, "I can't recommend a candidate.");

  const factual = parseChatSuccess({ answer_markdown: "One Senate race is stored.", sources: [], refused: false, mode: "factual" });
  assert.ok(factual.ok);
  assert.equal(factual?.mode, "factual");
  assert.equal(parseChatSuccess({ refused: false }).ok, false);
  assert.equal(parseRetryAfterSeconds("12", 0), 12);
  assert.equal(parseRetryAfterSeconds("Wed, 21 Oct 2015 07:28:00 GMT", Date.UTC(2015, 9, 21, 7, 27)), 60);
});

test("answer markdown renders structure without raw heading marks or html", () => {
  const blocks = parseMarkdown( "## Senate\n\nOne **stored** race.\n\n- [FEC](https://www.fec.gov/data/)\n- <script>alert(1)</script>\n\n1. First filing\n\n[skip](javascript:alert(1))" );
  assert.equal(blocks[0]?.type, "h");
  if (blocks[0]?.type === "h") { assert.equal(blocks[0].level, 2); assert.equal(blocks[0].inlines.some((item) => item.type === "text" && item.text.includes("##")), false); assert.deepEqual(blocks[0].inlines, [{ type: "text", text: "Senate" }]); }
  const paragraph = blocks[1];
  assert.equal(paragraph?.type, "p");
  if (paragraph?.type === "p") { const inlines = paragraph.lines.flat(); assert.equal(inlines.some((item) => item.type === "bold"), true); }
  const list = blocks[2];
  assert.equal(list?.type, "ul");
  if (list?.type === "ul") { assert.equal(list.items[0]?.some((item) => item.type === "link"), true); const script = list.items[1]?.find((item) => item.type === "text"); assert.equal(script?.type === "text" && script.text.includes("<script>"), true); }
  assert.equal(blocks[3]?.type, "ol");
  const skipped = JSON.stringify(blocks);
  assert.equal(skipped.includes("javascript:"), false);
  assert.equal(skipped.includes('"text":"skip"'), true);
});

test("candidate rows prefer a stored party label and omit it when absent", () => {
  const labeled = fromCandidateItem({ entityType: "candidate", candidateId: "H4CA12019", raceId: "2026-house-CA-07", displayName: "Jane Doe", office: "house", partyAffiliation: "DEM", partyLabel: "Democratic Party" });
  assert.equal(labeled?.partyLabel, "Democratic Party");
  const plain = fromCandidateItem({ entityType: "candidate", candidateId: "H4CA12019", raceId: "2026-house-CA-07", displayName: "Jane Doe", office: "house", partyAffiliation: "XYZ" });
  assert.equal(plain?.partyLabel, null);
  const candidate: Candidate = { candidateId: "H4CA12019", raceId: "2026-house-CA-07", displayName: "Jane Doe", nameAsFiled: null, office: "house", partyAffiliation: "DEM", fecCandidateId: "H4CA12019", sourceUrl: null, sourceLoadedAt: null, updatedAt: null };
  assert.equal("partyLabel" in toCandidateItem(candidate), false);
  const presented = presentCandidate({ ...candidate, partyLabel: "Democratic Party" });
  assert.equal(presented?.partyLabel, "Democratic Party");
  const unknown = presentCandidate({ ...candidate, partyAffiliation: "XYZ", partyLabel: null });
  assert.equal(unknown?.partyCode, "XYZ");
  assert.equal(unknown?.partyLabel, "XYZ");
});
