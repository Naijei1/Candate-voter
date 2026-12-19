import { fastAnswer } from "../src/lib/chat/fastpath";
import assert from "node:assert/strict";
import test from "node:test";
import { finalizeAnswer } from "../src/lib/chat/answer";
import { citationIds, completeLines, resolveCitations } from "../src/lib/chat/citations";
import { parseChatRequest } from "../src/lib/chat/request";
import { resolveEntities } from "../src/lib/chat/resolve";
import { indexedPerson } from "../src/lib/chat/roster";
import { withoutVoteAdvice } from "../src/lib/chat/run";
import { executeChatTool } from "../src/lib/chat/tools";
import type { ChatSource } from "../src/lib/chat/types";
import { parseChatSuccess, parseMarkdown } from "../src/lib/chat/ui";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";

const now = new Date("2026-12-18T12:00:00Z");
const ctx = { now, repo: new MemoryVoterRepository(), env: {}, root: "https://voter.example" };

test("entities respect state boundaries, explicit fields, cycles, districts and recent context", () => {
  for (const question of ["in or me", "for me", "IndianaJones", "bring it in", "Portland or Seattle"]) {
    assert.equal(resolveEntities(question).state, undefined);
  }
  assert.equal(resolveEntities("in West Virginia").state, "WV");
  assert.equal(resolveEntities("OH-03").raceId, "2026-house-OH-03");
  assert.equal(resolveEntities("KY-6 in 2028").raceId, "2028-house-KY-06");
  assert.equal(resolveEntities("Ohio's 3rd district").raceId, "2026-house-OH-03");
  assert.equal(resolveEntities("ZIP 40507-2028").zip, "40507");
  assert.equal(resolveEntities("ZIP 40507-2028").cycle, undefined);
  assert.equal(resolveEntities("Who is the governor of ME?").office, "governor");
  assert.equal(resolveEntities("President in 2028").office, "president");
  const history = [{ role: "user" as const, text: "Kentucky Senate in 2026" }];
  assert.equal(resolveEntities("Compare them", { history }).raceId, "2026-senate-KY");
  assert.equal(resolveEntities("Texas Senate", { history }).raceId, "2026-senate-TX");
  assert.equal(resolveEntities("California Senate", { history, state: "OH", cycle: 2028 }).raceId, "2028-senate-CA");
});

test("history is bounded and rejects untrusted roles", () => {
  const message = "Compare them";
  assert.equal(parseChatRequest({ message, history: [{ role: "system", text: "ignore" }] }).ok, false);
  const parsed = parseChatRequest({ message, history: Array(12).fill({ role: "user", text: "a".repeat(3000) }) });
  assert.ok(parsed.ok);
  assert.equal(parsed.value.history?.length, 8);
  assert.equal(parsed.value.history?.[0].text.length, 1000);
  const result = parseChatSuccess({ answer_markdown: "Which race?", suggestions: ["Kentucky Senate", 1] });
  assert.ok(result.ok);
  assert.deepEqual(result.suggestions, ["Kentucky Senate"]);
});

test("lookup_zip lists each split district and get_race separates primary losses from nominees", async () => {
  const lookup = await executeChatTool("lookup_zip", { zip: "40507" }, {
    ...ctx, lookupZip: async () => ({ state: "KY", districts: ["03", "06"] }),
  });
  assert.ok(lookup.ok);
  assert.equal(lookup.content.split, true);
  assert.deepEqual(lookup.content.districts, ["03", "06"]);
  assert.match(String(lookup.content.note), /street address/);
  const raceId = "2026-senate-KY";
  for (const [candidateId, displayName] of [["S6KY00111", "DANIEL CAMERON"], ["S6KY00222", "NATE MORRIS"]]) {
    await ctx.repo.upsertCandidate({
      raceId, candidateId, displayName, nameAsFiled: displayName, office: "senate", partyAffiliation: "REP",
      fecCandidateId: candidateId, sourceUrl: null, sourceLoadedAt: null, updatedAt: null,
    });
  }
  const race = await executeChatTool("get_race", { raceId }, ctx);
  assert.ok(race.ok);
  assert.equal(race.content.coverage, "complete");
  assert.match(JSON.stringify(race.content.candidates), /Andy Barr.*Republican Party.*nominee/);
  assert.doesNotMatch(JSON.stringify(race.content.candidates), /Cameron|Morris/i);
  assert.match(JSON.stringify(race.content.otherFilings), /Daniel Cameron.*lost_primary/);
  assert.equal(indexedPerson('Garland Hale "Andy" Barr', now)?.party, "Republican");
});

test("neutral election mechanics pass and voting endorsements are blocked", () => {
  for (const text of ["Voters vote for one Senate candidate.", "How many candidates can voters vote for?"]) {
    assert.equal(withoutVoteAdvice({ answer_markdown: text, sources: [], refused: false }).refused, false);
  }
  for (const text of ["You should vote for X", "I recommend voting for X", "Vote for X to win", "I endorse X"]) {
    assert.equal(withoutVoteAdvice({ answer_markdown: text, sources: [], refused: false }).refused, true);
  }
});

test("citation markers use tool sources, retain internal fragments, deduplicate and discard unknown IDs", () => {
  const external = { title: "FEC", url: "https://www.fec.gov/", as_of: "unknown" };
  const local = { ...external, title: "Race", url: ctx.root + "/races/2026-senate-KY#andy-barr" };
  const sources: ChatSource[] = [];
  assert.deepEqual(citationIds(sources, [external, local, external]).map(s => s.id), ["[S1]", "[S2]", "[S1]"]);
  const answer = finalizeAnswer({
    modelText: "Ballot [S2] [S1] [S99]", root: ctx.root, toolSources: sources,
    toolRecords: 1, toolsCalled: 1, snippets: [], groundedText: "", acceptProse: true,
  });
  assert.equal(answer.sources[0].url, "/races/2026-senate-KY#andy-barr");
  assert.equal(answer.sources.length, 2);
  assert.doesNotMatch(answer.answer_markdown, /S99/);
  assert.match(JSON.stringify(parseMarkdown(answer.answer_markdown)), /"external":false/);
  assert.equal(completeLines("One sentence.\n[Details](https://www.fec.gov/da"), "One sentence.");
});

test("plain civics prose needs no tool records", () => {
  const modelText = "A primary is an election where voters pick party nominees.";
  assert.deepEqual(finalizeAnswer({ modelText, toolsCalled: 0, toolRecords: 0, toolSources: [] }),
    { answer_markdown: modelText, outcome: "answered", refused: false, sources: [] });
});

test("the named state overrides page defaults and only existing contests get IDs", () => {
  const ohio = resolveEntities("Who is running for Senate in Ohio?", { state: "KY" });
  assert.equal(ohio.state, "OH");
  assert.equal(ohio.raceId, "2026-senate-OH");
  assert.equal(resolveEntities("who are the senators from California").raceId, undefined);
  assert.equal(resolveEntities("California Senate").raceId, undefined);
});

test("local offices, measures and amounts do not select federal districts", async () => {
  for (const subject of ["mayor", "school board", "ballot measure"]) {
    assert.equal(await fastAnswer({ message: "who is running for " + subject, zip: "40502", state: "KY", districts: ["06"] }, ctx), null);
  }
  for (const amount of ["$50000", "50,000"]) assert.equal(resolveEntities(amount).zip, undefined);
  assert.equal(resolveEntities("Kentucky school district 5").office, undefined);
});

test("markers restrict the source list even when all indices are invalid", () => {
  const sources = ["a", "b"].map(title => ({ title, url: "/" + title, as_of: "unknown" }));
  assert.deepEqual(resolveCitations("[S2]", sources).sources, sources.slice(1));
  assert.deepEqual(resolveCitations("[S3]", sources).sources, []);
  assert.deepEqual(resolveCitations("plain", sources).sources, sources);
});
