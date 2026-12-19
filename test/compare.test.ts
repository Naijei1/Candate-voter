import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import manifest from "../src/app/manifest";
import { createRateLimiter, trustedClientAddress } from "../src/lib/chat/rate-limit";
import { CHAT_SYSTEM_PROMPT } from "../src/lib/chat/pipeline";
import { compareBasis, compareOption, COMPARE_RACE_IDS, REFUSALS, type CompareBasis } from "../src/lib/compare/evidence";
import { AI_CACHE_MS, createCompareService, FALLBACK_CACHE_MS } from "../src/lib/compare/service";
import { recordsOnlySummary, type CompareSummary, summarizeRace, validateClaims, parseModelJson } from "../src/lib/compare/summarize";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { brand } from "../src/content/brand";
import { type ConverseFn } from "../src/lib/chat/types";
import { KY_CONSTITUTIONAL_OFFICERS, KY_SENATORS } from "../src/lib/site/ky-statewide";
import { checkFields } from "./harness";

describe("Answer cache", () => {
  function summary(mode: "ai" | "records"): CompareSummary { const basis = compareBasis("2026-senate-KY"); assert.ok(basis); return { ...recordsOnlySummary(basis, null), mode }; }
  test("compare service caches answers, caches failures briefly, and caps model calls", async () => {
    let clock = 1_000_000; let calls = 0; let mode: "ai" | "records" = "records"; const service = createCompareService({ now: () => clock, limiter: createRateLimiter({ limit: 100, windowMs: 60_000 }), globalLimiter: createRateLimiter({ limit: 2, windowMs: 60_000 }), summarize: async () => { calls += 1; return summary(mode); } });
    equal(await service.handle("2026-house-CA-01", "a"), null); for (let i = 0; i < 5; i += 1) equal((await service.handle("2026-senate-KY", `visitor-${i}`))?.status, 200); equal(calls, 1); clock += FALLBACK_CACHE_MS + 1; mode = "ai"; await service.handle("2026-senate-KY", "a"); equal(calls, 2); clock += FALLBACK_CACHE_MS * 2;
    await service.handle("2026-senate-KY", "b"); equal(calls, 2); clock += AI_CACHE_MS; await service.handle("2026-house-KY-01", "c"); await service.handle("2026-house-KY-02", "d"); const capped = await service.handle("2026-house-KY-03", "e"); equal(capped?.status, 429); assert.ok(capped?.headers?.["retry-after"]); equal(calls, 4);
  });
  test("compare shares one daily check for concurrent misses and skips cache hits", async () => {
    let checks = 0;
    const service = createCompareService({ limiter: createRateLimiter({ limit: 100, windowMs: 60_000 }), globalLimiter: createRateLimiter({ limit: 100, windowMs: 60_000 }), usesModel: (basis) => basis.raceId !== "2026-house-KY-01", dailyLimiter: { async take() {
      checks++; return checks === 1 ? { ok: true } : { ok: false, retryAfterSeconds: 10 };
    } }, summarize: async () => summary("ai"), });
    const race = "2026-senate-KY"; const results = await Promise.all([service.handle(race, "a"), service.handle(race, "b")]); deepEqual(results.map((result) => result?.status), [200, 200]); equal((await service.handle(race, "c"))?.status, 200); equal((await service.handle("2026-house-KY-01", "d"))?.status, 200); equal(checks, 1);
    const denied = await service.handle("2026-house-KY-02", "e"); equal(denied?.status, 429); equal(denied?.body.error, "rate_limited"); equal(denied?.headers?.["retry-after"], "10"); equal(checks, 2);
  });
  test("concurrent requests for one race spend one global slot and keep separate IP limits", async () => {
    let summaries = 0; const service = createCompareService({ limiter: createRateLimiter({ limit: 1, windowMs: 60_000 }), globalLimiter: createRateLimiter({ limit: 2, windowMs: 60_000 }), async summarize(basis) { summaries += 1; return recordsOnlySummary(basis, null); } }); const raceId = "2026-senate-KY";
    const results = await Promise.all(["a", "b", "c", "d"].map((ip) => service.handle(raceId, ip))); deepEqual(results.map((result) => result?.status), [200, 200, 200, 200]); equal(summaries, 1); const otherRace = "2026-house-KY-01"; equal((await service.handle(otherRace, "a"))?.status, 429);
    equal((await service.handle(otherRace, "b"))?.status, 429); equal((await service.handle(otherRace, "e"))?.status, 200); equal(summaries, 2); equal((await service.handle("2026-house-KY-02", "f"))?.status, 429);
  });
  test("compare subtracts both counter waits from the summary budget", async () => {
    let clock = 1_000_000;
    const service = createCompareService({ now: () => clock, limiter: { take: () => { clock += 1_000; return { ok: true }; } }, globalLimiter: createRateLimiter({ limit: 2, windowMs: 60_000 }), dailyLimiter: { take: () => { clock += 1_500; return { ok: true }; } }, usesModel: () => true, async summarize(basis, budgetMs) { equal(budgetMs, 12_500); return recordsOnlySummary(basis, null); }, });
    equal((await service.handle("2026-senate-KY", "a"))?.status, 200);
  });
  test("rate-limit address comes from the CloudFront viewer hop", () => {
    const req = (xff: string) => new Request("https://example.com/api/compare", { headers: { "x-forwarded-for": xff } }); equal(trustedClientAddress(req("203.0.113.9, 64.252.67.70")), "203.0.113.9"); equal(trustedClientAddress(req("1.1.1.1, 203.0.113.9, 64.252.67.70")), "203.0.113.9");
    equal(trustedClientAddress(req("203.0.113.9")), "203.0.113.9"); equal(trustedClientAddress(new Request("https://example.com/")), "unknown"); equal(trustedClientAddress(req("1.1.1.1, <script>, 64.252.67.70")), "unknown");
  });
  test("home page sends only race titles and ballot facts; candidate records load per race", () => {
    for (const id of COMPARE_RACE_IDS) {
      const basis = compareBasis(id); assert.ok(basis); const option = compareOption(basis); equal(option.ballot.every((row) => !row.personId), true); equal("evidence" in option, false); for (const claim of option.know) for (const cite of claim.cites) assert.ok(option.ballot.some((row) => row.id === cite));
    }
    const records = summary("records"); assert.ok(records.evidence.length > 0); equal(records.evidence.every((row) => row.personId), true);
  });
  test("Ask covers the 50 states and the map tabs say what they show", () => { match(CHAT_SYSTEM_PROMPT, /all 50 states/); match(CHAT_SYSTEM_PROMPT, /Kentucky/); equal(/President, Senate, and House races/.test(CHAT_SYSTEM_PROMPT), false); equal(/ask which state or race/i.test(CHAT_SYSTEM_PROMPT), false); });
  test("the records comparison includes evidence", () => { assert.ok(summary("records").evidence[0]); });
});

describe("Evidence and presentation", () => {
  test("the site uses THE VOTE branding", () => { equal(brand.name, "THE VOTE"); equal(manifest().name, brand.name); equal(manifest().theme_color, "#14171A"); });
  test("statewide panel lists 2 senators and the 7 constitutional officers with sources", () => {
    equal(KY_SENATORS.length, 2); deepEqual( KY_CONSTITUTIONAL_OFFICERS.map((row) => row.office), [ "Governor", "Lieutenant Governor", "Attorney General", "Secretary of State", "State Treasurer", "Auditor of Public Accounts", "Commissioner of Agriculture" ] );
    for (const row of [...KY_SENATORS, ...KY_CONSTITUTIONAL_OFFICERS]) {
      assert.ok(row.sources.length > 0, row.name); for (const source of row.sources) match(source.url, /^https:\/\//); match(row.officialSite, /^https:\/\//); match(row.term, /\d{4}/);
      if (row.photo) { match(row.photo.license, /^(Public domain|CC0|CC BY(?:-SA)? \d+\.\d+)$/); match(row.photo.sourceUrl, /^https:\/\//); assert.ok(existsSync(join("public", row.photo.src)), row.photo.src); }
    }
    const beshear = KY_CONSTITUTIONAL_OFFICERS.find((row) => row.office === "Governor"); equal(beshear?.name, "Andy Beshear"); const text = `${beshear?.term} ${beshear?.note}`; equal(/seeking|re-?election|running for/i.test(text), false); match(text, /Term-limited in 2027/);
    assert.ok(KY_CONSTITUTIONAL_OFFICERS.every((row) => row.photo?.credit));
  });
  function senateBasis(): CompareBasis { const basis = compareBasis("2026-senate-KY"); assert.ok(basis); return basis; }
  test("compare basis holds only cited records and ballot facts", () => {
    for (const id of COMPARE_RACE_IDS) { const basis = compareBasis(id); assert.ok(basis, id); for (const row of basis.evidence) match(row.sourceUrl, /^https:\/\//); for (const claim of basis.know) { assert.ok(claim.cites.length > 0); for (const cite of claim.cites) assert.ok(basis.evidence.some((row) => row.id === cite)); } }
    equal(compareBasis("2026-house-CA-01"), null); const senate = senateBasis(); assert.ok(!senate.know.some((claim) => /Open seat/.test(claim.text)));
  });
  test("compare vote evidence names the bill and retains its roll-call citation", () => {
    const vote = senateBasis().evidence.find((row) => row.personId === "S6KY00286" && row.kind === "vote"); equal(vote?.text, "Voted Yea on S. 2403 (Retire through Ownership Act)."); equal(vote?.sourceUrl, "https://clerk.house.gov/evs/2026/roll314.xml");
  });
  test("claims without two candidates' citations, with unknown ids, or with predictions are dropped", () => {
    const basis = senateBasis(); const barr = basis.evidence.find((row) => row.personName === "Andy Barr")?.id as string; const barr2 = basis.evidence.filter((row) => row.personName === "Andy Barr")[1]?.id as string; const booker = basis.evidence.find((row) => row.personName === "Charles Booker")?.id as string;
    const kept = validateClaims( [ { text: "Barr and Booker take different approaches on data centers.", cites: [barr, booker] }, { text: "No citation at all.", cites: [] }, { text: "Only one candidate cited.", cites: [barr, barr2] }, { text: "Made-up id.", cites: ["E999", booker] }, { text: "Barr will win this race.", cites: [barr, booker] }, { text: "Barr is the worst candidate; Booker is the strongest choice.", cites: [barr, booker] }, { text: "Booker is the better candidate on housing.", cites: [barr, booker] }, { text: "Barr is the front-runner and Booker the underdog.", cites: [barr, booker] }, { text: "Booker is rated higher than Barr by teachers.", cites: [barr, booker] }, { text: "Voters should choose Barr.", cites: [barr, booker] }, { text: "Ballot ids do not count as candidate records.", cites: ["B1", booker] }, "not an object", ], basis, );
    deepEqual(kept.map((claim) => claim.text), ["Barr and Booker take different approaches on data centers."]); deepEqual(validateClaims("nope", basis), []); equal( validateClaims([{ text: "Barr backs stronger border security; Booker backs better pay for teachers.", cites: [barr, booker] }], basis).length, 1 );
    deepEqual(parseModelJson('```json\n{"differ":[],"agree":[]}\n```'), { differ: [], agree: [] }); equal(parseModelJson("no json here"), null);
  });
  test("compare summary uses the model only through validated claims, and refuses plainly otherwise", async () => {
    const basis = senateBasis(); const barr = basis.evidence.find((row) => row.personName === "Andy Barr")?.id as string; const booker = basis.evidence.find((row) => row.personName === "Charles Booker")?.id as string; let sawNoTools = false;
    const fake: ConverseFn = async (input) => {
      sawNoTools = input.noTools === true; match(input.messages[0]?.content[0] && "text" in input.messages[0].content[0] ? input.messages[0].content[0].text : "", /Records:/);
      return { stopReason: "end_turn", message: { role: "assistant", content: [{ text: JSON.stringify({ differ: [{ text: "They differ on data centers.", cites: [barr, booker] }], agree: [{ text: "Uncited.", cites: [] }] }) }] } };
    };
    const ai = await summarizeRace(basis, { converse: fake, modelId: "test" }); equal(sawNoTools, true); equal(ai.mode, "ai"); equal(ai.differ.length, 1); equal(ai.agree.length, 0); equal(ai.agreeRefusal, REFUSALS.agree); equal(ai.differRefusal, null); const off = await summarizeRace(basis, { converse: null, modelId: "test" });
    checkFields(off, { mode: "records", differRefusal: null, agreeRefusal: null }); const toolCall: ConverseFn = async () => ({ stopReason: "tool_use", message: { role: "assistant", content: [] } }); equal((await summarizeRace(basis, { converse: toolCall, modelId: "test" })).mode, "records");
    const broken: ConverseFn = async () => { throw new Error("boom"); }; equal((await summarizeRace(basis, { converse: broken, modelId: "test" })).mode, "records"); const thin: CompareBasis = { ...basis, evidence: basis.evidence.filter((row) => !row.personId || row.personName === "Andy Barr") }; let called = false;
    const never: ConverseFn = async () => { called = true; throw new Error("should not be called"); }; const refused = await summarizeRace(thin, { converse: never, modelId: "test" }); equal(called, false); equal(refused.differRefusal, REFUSALS.notEnough); equal(refused.agreeRefusal, REFUSALS.notEnough);
  });
  test("the full Senate comparison allows enough output for cited differences and agreements", async () => {
    const basis = senateBasis(); equal(basis.people.length, 4); const barr = basis.evidence.find((row) => row.personName === "Andy Barr" && row.text.includes("Ratepayer Protection Act")); const booker = basis.evidence.find((row) => row.personName === "Charles Booker" && row.text.includes("pause")); assert.ok(barr && booker);
    const cites = [barr.id, booker.id]; const differ = [{ text: "Barr voted for the Ratepayer Protection Act. Booker supports a pause on new AI data centers.", cites }]; const agree = [{ text: "Barr and Booker both support addressing household costs.", cites: ["E1", "E15"] }];
    const summary = await summarizeRace(basis, { modelId: "test", converse: async ({ maxTokens }) => { const complete = maxTokens > 900; return { stopReason: complete ? "end_turn" : "max_tokens", message: { role: "assistant", content: [{ text: complete ? JSON.stringify({ differ, agree }) : '{"differ":[' }] } }; } });
    equal(summary.mode, "ai"); deepEqual(summary.differ, differ); deepEqual(summary.agree, agree); assert.ok([...differ, ...agree].every((claim) => claim.cites.every((id) => summary.evidence.some((row) => row.id === id && row.sourceUrl))));
  });
  test("comparison requests for the same race share one model call while it runs", async () => {
    const { singleFlight } = await import("../src/lib/compare/single-flight"); const pending = new Map<string, Promise<number>>(); let calls = 0; let release: (value: number) => void = () => {}; const work = () => { calls += 1; return new Promise<number>((resolve) => { release = resolve; }); };
    const first = singleFlight(pending, "race", work); const second = singleFlight(pending, "race", work); equal(first, second); equal(calls, 1); release(7); deepEqual(await Promise.all([first, second]), [7, 7]); equal(pending.size, 0); await singleFlight(pending, "race", async () => { calls += 1; return 8; }); equal(calls, 2);
  });
});
