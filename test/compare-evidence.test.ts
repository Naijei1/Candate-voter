import manifest from "../src/app/manifest";
import { join } from "node:path";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { brand } from "../src/content/brand";
import { compareBasis, REFUSALS, COMPARE_RACE_IDS, type CompareBasis } from "../src/lib/compare/evidence";
import { summarizeRace, validateClaims, parseModelJson } from "../src/lib/compare/summarize";
import type { ConverseFn } from "../src/lib/chat/types";
import { KY_CONSTITUTIONAL_OFFICERS, KY_SENATORS } from "../src/lib/site/ky-statewide";

test("the site uses THE VOTE branding", () => { assert.equal(brand.name, "THE VOTE"); assert.equal(manifest().name, brand.name); assert.equal(manifest().theme_color, "#14171A"); });

test("statewide panel lists 2 senators and the 7 constitutional officers with sources", () => {
  assert.equal(KY_SENATORS.length, 2);
  assert.deepEqual( KY_CONSTITUTIONAL_OFFICERS.map((row) => row.office), [ "Governor", "Lieutenant Governor", "Attorney General", "Secretary of State", "State Treasurer", "Auditor of Public Accounts", "Commissioner of Agriculture" ] );
  for (const row of [...KY_SENATORS, ...KY_CONSTITUTIONAL_OFFICERS]) {
    assert.ok(row.sources.length > 0, row.name);
    for (const source of row.sources) assert.match(source.url, /^https:\/\//);
    assert.match(row.officialSite, /^https:\/\//);
    assert.match(row.term, /\d{4}/);
    if (row.photo) { assert.match(row.photo.license, /^(Public domain|CC0|CC BY(?:-SA)? \d+\.\d+)$/); assert.match(row.photo.sourceUrl, /^https:\/\//); assert.ok(existsSync(join("public", row.photo.src)), row.photo.src); }
  }
  const beshear = KY_CONSTITUTIONAL_OFFICERS.find((row) => row.office === "Governor");
  assert.equal(beshear?.name, "Andy Beshear");
  const text = `${beshear?.term} ${beshear?.note}`;
  assert.equal(/seeking|re-?election|running for/i.test(text), false);
  assert.match(text, /Term-limited in 2027/);
  assert.ok(KY_CONSTITUTIONAL_OFFICERS.every((row) => row.photo?.credit));
});

function senateBasis(): CompareBasis { const basis = compareBasis("2026-senate-KY"); assert.ok(basis); return basis; }

test("compare basis holds only cited records and ballot facts", () => {
  for (const id of COMPARE_RACE_IDS) { const basis = compareBasis(id); assert.ok(basis, id); for (const row of basis.evidence) assert.match(row.sourceUrl, /^https:\/\//); for (const claim of basis.know) { assert.ok(claim.cites.length > 0); for (const cite of claim.cites) assert.ok(basis.evidence.some((row) => row.id === cite)); } }
  assert.equal(compareBasis("2026-house-CA-01"), null);
  const senate = senateBasis();
  assert.ok(!senate.know.some((claim) => /Open seat/.test(claim.text)));
});

test("compare vote evidence names the bill and retains its roll-call citation", () => { const vote = senateBasis().evidence.find((row) => row.personId === "S6KY00286" && row.kind === "vote"); assert.equal(vote?.text, "Voted Yea on S. 2403 (Retire through Ownership Act)."); assert.equal(vote?.sourceUrl, "https://clerk.house.gov/evs/2026/roll314.xml"); });

test("claims without two candidates' citations, with unknown ids, or with predictions are dropped", () => {
  const basis = senateBasis();
  const barr = basis.evidence.find((row) => row.personName === "Andy Barr")?.id as string;
  const barr2 = basis.evidence.filter((row) => row.personName === "Andy Barr")[1]?.id as string;
  const booker = basis.evidence.find((row) => row.personName === "Charles Booker")?.id as string;
  const kept = validateClaims(
    [
      { text: "Barr and Booker take different approaches on data centers.", cites: [barr, booker] },
      { text: "No citation at all.", cites: [] },
      { text: "Only one candidate cited.", cites: [barr, barr2] },
      { text: "Made-up id.", cites: ["E999", booker] },
      { text: "Barr will win this race.", cites: [barr, booker] },
      { text: "Barr is the worst candidate; Booker is the strongest choice.", cites: [barr, booker] },
      { text: "Booker is the better candidate on housing.", cites: [barr, booker] },
      { text: "Barr is the front-runner and Booker the underdog.", cites: [barr, booker] },
      { text: "Booker is rated higher than Barr by teachers.", cites: [barr, booker] },
      { text: "Voters should choose Barr.", cites: [barr, booker] },
      { text: "Ballot ids do not count as candidate records.", cites: ["B1", booker] },
      "not an object",
    ],
    basis,
  );
  assert.deepEqual(kept.map((claim) => claim.text), ["Barr and Booker take different approaches on data centers."]);
  assert.deepEqual(validateClaims("nope", basis), []);
  assert.equal( validateClaims([{ text: "Barr backs stronger border security; Booker backs better pay for teachers.", cites: [barr, booker] }], basis).length, 1 );
  assert.deepEqual(parseModelJson('```json\n{"differ":[],"agree":[]}\n```'), { differ: [], agree: [] });
  assert.equal(parseModelJson("no json here"), null);
});

test("compare summary uses the model only through validated claims, and refuses plainly otherwise", async () => {
  const basis = senateBasis();
  const barr = basis.evidence.find((row) => row.personName === "Andy Barr")?.id as string;
  const booker = basis.evidence.find((row) => row.personName === "Charles Booker")?.id as string;
  let sawNoTools = false;
  const fake: ConverseFn = async (input) => {
    sawNoTools = input.noTools === true;
    assert.match(input.messages[0]?.content[0] && "text" in input.messages[0].content[0] ? input.messages[0].content[0].text : "", /Records:/);
    return { stopReason: "end_turn", message: { role: "assistant", content: [{ text: JSON.stringify({ differ: [{ text: "They differ on data centers.", cites: [barr, booker] }], agree: [{ text: "Uncited.", cites: [] }] }) }] } };
  };
  const ai = await summarizeRace(basis, { converse: fake, modelId: "test" });
  assert.equal(sawNoTools, true);
  assert.equal(ai.mode, "ai");
  assert.equal(ai.differ.length, 1);
  assert.equal(ai.agree.length, 0);
  assert.equal(ai.agreeRefusal, REFUSALS.agree);
  assert.equal(ai.differRefusal, null);

  const off = await summarizeRace(basis, { converse: null, modelId: "test" });
  assert.equal(off.mode, "records");
  assert.equal(off.differRefusal, null);
  assert.equal(off.agreeRefusal, null);

  const toolCall: ConverseFn = async () => ({ stopReason: "tool_use", message: { role: "assistant", content: [] } });
  assert.equal((await summarizeRace(basis, { converse: toolCall, modelId: "test" })).mode, "records");

  const broken: ConverseFn = async () => { throw new Error("boom"); };
  assert.equal((await summarizeRace(basis, { converse: broken, modelId: "test" })).mode, "records");

  const thin: CompareBasis = { ...basis, evidence: basis.evidence.filter((row) => !row.personId || row.personName === "Andy Barr") };
  let called = false;
  const never: ConverseFn = async () => { called = true; throw new Error("should not be called"); };
  const refused = await summarizeRace(thin, { converse: never, modelId: "test" });
  assert.equal(called, false);
  assert.equal(refused.differRefusal, REFUSALS.notEnough);
  assert.equal(refused.agreeRefusal, REFUSALS.notEnough);
});

test("the full Senate comparison allows enough output for cited differences and agreements", async () => {
  const basis = senateBasis();
  assert.equal(basis.people.length, 4);
  const barr = basis.evidence.find((row) => row.personName === "Andy Barr" && row.text.includes("Ratepayer Protection Act"));
  const booker = basis.evidence.find((row) => row.personName === "Charles Booker" && row.text.includes("pause"));
  assert.ok(barr && booker);
  const cites = [barr.id, booker.id];
  const differ = [{ text: "Barr voted for the Ratepayer Protection Act. Booker supports a pause on new AI data centers.", cites }];
  const agree = [{ text: "Barr and Booker both support addressing household costs.", cites: ["E1", "E15"] }];
  const summary = await summarizeRace(basis, { modelId: "test", converse: async ({ maxTokens }) => { const complete = maxTokens > 900; return { stopReason: complete ? "end_turn" : "max_tokens", message: { role: "assistant", content: [{ text: complete ? JSON.stringify({ differ, agree }) : '{"differ":[' }] } }; } });
  assert.equal(summary.mode, "ai");
  assert.deepEqual(summary.differ, differ);
  assert.deepEqual(summary.agree, agree);
  assert.ok([...differ, ...agree].every((claim) => claim.cites.every((id) => summary.evidence.some((row) => row.id === id && row.sourceUrl))));
});

test("comparison requests for the same race share one model call while it runs", async () => {
  const { singleFlight } = await import("../src/lib/compare/single-flight");
  const pending = new Map<string, Promise<number>>();
  let calls = 0;
  let release: (value: number) => void = () => {};
  const work = () => { calls += 1; return new Promise<number>((resolve) => { release = resolve; }); };
  const first = singleFlight(pending, "race", work);
  const second = singleFlight(pending, "race", work);
  assert.equal(first, second);
  assert.equal(calls, 1);
  release(7);
  assert.deepEqual(await Promise.all([first, second]), [7, 7]);
  assert.equal(pending.size, 0);
  await singleFlight(pending, "race", async () => { calls += 1; return 8; });
  assert.equal(calls, 2);
});
