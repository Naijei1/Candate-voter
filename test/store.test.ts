import { GetCommand, UpdateCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import assert, { deepEqual, equal, match } from "node:assert/strict";
import test, { describe } from "node:test";
import { memoizeRead } from "../src/lib/cache/memo";
import { consolidatePresidentialDuplicates, houseCoverageForRaces, loadVisibleCandidates, loadVisibleRace, normalizePersonName, planPresidentialDuplicates, visibleRaces } from "../src/lib/data/model";
import { buildSetExpression, createDynamoRepository, toCandidateItem, toRaceItem, toWatermarkItem } from "../src/lib/data/repository";
import { type FetchedForm2Page } from "../src/lib/finance/fec";
import { runIngest } from "../src/lib/ingest/index";
import { createAiLimits, trustedClientAddress } from "../src/lib/limits/dynamo-limit";
import { type Candidate, type Filing, type IngestWatermark, type Race } from "../src/lib/types";
import { cases, checkFields, makeCandidate, makeRace, memoryRepo, withRepo } from "./harness";

describe("Records", () => {
  const updatedAt = "2026-10-26T05:00:00.000Z"; function race(partial: Pick<Race, "raceId" | "office" | "cycle" | "title"> & Partial<Race>): Race { return makeRace({ sourceUrl: "https://www.fec.gov/data/candidates/?district=01", updatedAt, ...partial }); }
  function candidate( partial: Pick<Candidate, "candidateId" | "displayName" | "raceId" | "office"> & Partial<Candidate> ): Candidate { return makeCandidate({ nameAsFiled: partial.displayName, partyAffiliation: "REP", sourceUrl: null, sourceLoadedAt: "2026-10-01 00:00:00", updatedAt, ...partial }); }
  cases("normalize person name", [ ["CYRUS SAJNA", "Cyrus Sajna"], ["James n/a Athans", "James Athans"], ["N/A", null], ["JJ JOHNSON", "JJ Johnson"], ["Byron D.A. Ivey", "Byron D.A. Ivey"], ["Deja Maria Golden", "Deja Maria Golden"], ["O'BRIEN", "O'Brien"] ], ([input, expected]) => equal(normalizePersonName(input), expected));
  test("a filing wins over an empty stub for the same at-large seat", () => {
    const races = visibleRaces([ race({ raceId: "2026-house-WY-00", office: "house", cycle: 2026, state: "WY", district: "00", title: "U.S. House, Wyoming at-large", jurisdiction: "Wyoming at-large", updatedAt: null, empty: true }), race({ raceId: "2026-house-WY-01", office: "house", cycle: 2026, state: "WY", district: "01", title: "U.S. House, Wyoming District 1", jurisdiction: "Wyoming District 1" }), ]);
    equal(races.length, 1); equal(races[0]?.raceId, "2026-house-WY-00"); equal(races[0]?.empty, undefined); equal(houseCoverageForRaces(races, [2026], "WY")[0]?.districtsWithFilings, 1);
  });
  test("visible races fold Wyoming district 1 into at-large and count it once", async () => {
    const races = visibleRaces([ race({ raceId: "2026-house-WY-01", office: "house", cycle: 2026, state: "WY", district: "01", title: "U.S. House, Wyoming District 1", jurisdiction: "Wyoming District 1" }), race({ raceId: "2026-house-WY-00", office: "house", cycle: 2026, state: "WY", district: "00", title: "U.S. House, Wyoming at-large", jurisdiction: "Wyoming at-large", sourceUrl: "https://www.fec.gov/data/candidates/?district=00" }), race({ raceId: "2026-house-CA-07", office: "house", cycle: 2026, state: "CA", district: "07", title: "U.S. House, California District 7" }), ]);
    deepEqual(races.map((item) => item.raceId), ["2026-house-CA-07", "2026-house-WY-00"]); equal(races.find((item) => item.state === "WY")?.title, "U.S. House, Wyoming at-large"); const coverage = houseCoverageForRaces(races, [2026], "WY");
    deepEqual(coverage, [{ cycle: 2026, state: "WY", districtsWithFilings: 1, districtsTotal: 1 }]); const repo = memoryRepo(); for (const item of [ race({ raceId: "2026-house-WY-01", office: "house", cycle: 2026, state: "WY", district: "01", title: "U.S. House, Wyoming District 1" }) ]) { await repo.upsertRace(item); }
    await repo.upsertCandidate( candidate({ candidateId: "H6WY01181", displayName: "Richard L Dodson", raceId: "2026-house-WY-01", office: "house" }) ); const visible = await loadVisibleRace(repo, "2026-house-WY-01"); equal(visible?.raceId, "2026-house-WY-00"); equal(visible?.title, "U.S. House, Wyoming at-large");
    const filers = await loadVisibleCandidates(repo, "2026-house-WY-00"); deepEqual(filers.map((item) => item.displayName), ["Richard L Dodson"]);
  });
  test("presidential duplicates collapse on read and consolidate copies filings", async () => {
    const repo = await withRepo([ race({ raceId: "2028-president", office: "president", cycle: 2028, title: "President" }) ], [ candidate({ candidateId: "P80009640", displayName: "Cyrus Sajna", raceId: "2028-president", office: "president" }), candidate({ candidateId: "P00006890", displayName: "CYRUS SAJNA", raceId: "2028-president", office: "president" }) ]);
    const filing = (id: string, candidateId: string): Filing => ({ filingId: id, candidateId, raceId: "2028-president", formType: "F2", fecFilingId: id, imageNumber: null, filedAt: null, fecLoadTimestamp: "2026-05-01 00:00:00", sourceUrl: "https://docquery.fec.gov/cgi-bin/fecimg/?1", retrievedAt: updatedAt, updatedAt });
    await repo.upsertFiling(filing("1", "P80009640")); await repo.upsertFiling(filing("2", "P00006890")); const plans = planPresidentialDuplicates(await repo.listCandidatesForRace("2028-president")); equal(plans.length, 1); equal(plans[0]?.keep, "P00006890"); deepEqual(plans[0]?.drop, ["P80009640"]);
    const visible = await loadVisibleCandidates(repo, "2028-president"); deepEqual(visible.map((item) => item.candidateId), ["P00006890"]); equal(visible[0]?.displayName, "Cyrus Sajna"); const dry = await consolidatePresidentialDuplicates(repo, [2028], { apply: false }); equal(dry.dryRun, true); equal(dry.copiedFilings, 0);
    equal((await repo.listCandidatesForRace("2028-president")).length, 2); const applied = await consolidatePresidentialDuplicates(repo, [2028], { apply: true }); equal(applied.copiedFilings, 1); equal(await repo.getCandidate("P80009640"), null); const kept = await repo.listFilingsForCandidate("P00006890");
    deepEqual(kept.map((item) => item.filingId).sort(), ["1", "2"]);
  });
});

describe("Memoization", () => {
  const TEN_MINUTES = 600_000; const SIX_HOURS = 21_600_000; const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  test("concurrent misses share one read and fresh hits reuse its value", async () => {
    let reads = 0; let now = 0; const read = memoizeRead(async (key: string) => ({ key, read: ++reads }), (error) => { throw error; }, () => now); const [a, b] = await Promise.all([read("ky"), read("ky")]); equal(reads, 1); equal(a, b); now = TEN_MINUTES - 1; equal(await read("ky"), a); equal(reads, 1);
  });
  test("stale hits return immediately during a single background refresh", async () => {
    let reads = 0; let now = 0; let finish!: (value: number) => void; const pending = new Promise<number>((resolve) => { finish = resolve; }); const read = memoizeRead(async () => ++reads === 1 ? 1 : pending, (error) => { throw error; }, () => now); equal(await read("ky"), 1); now = TEN_MINUTES;
    deepEqual(await Promise.all([read("ky"), read("ky")]), [1, 1]); equal(reads, 2); finish(2); await flush(); equal(await read("ky"), 2); equal(reads, 2);
  });
  test("refresh failures keep the last good value for six hours and log once per outage", async () => {
    let reads = 0; let now = 0; const errors: unknown[] = []; const failure = new Error("unavailable"); const read = memoizeRead(async () => { if (++reads === 1) return "good"; throw failure; }, (error) => errors.push(error), () => now); equal(await read("ky"), "good"); now = TEN_MINUTES; equal(await read("ky"), "good");
    await flush(); equal(await read("ky"), "good"); equal(reads, 2); now = SIX_HOURS - 1; equal(await read("ky"), "good"); await flush(); now = SIX_HOURS; await assert.rejects(read("ky"), failure); equal(reads, 3); deepEqual(errors, [failure]);
  });
});

describe("DynamoDB expressions", () => {
  const writtenAt = "2026-10-26T05:00:00.000Z";
  function cursor(overrides: Partial<IngestWatermark> = {}): IngestWatermark { return { source: "fec-efile-form2", lastLoadTimestamp: "2026-10-25 18:29:15", lastRunAt: writtenAt, lastStatus: "success", lastError: null, pagesFetched: 1, filingsUpserted: 0, skipped: 0, updatedAt: writtenAt, ...overrides }; }
  function attributesOf(item: Record<string, unknown>): Record<string, unknown> { const attributes = { ...item }; delete attributes.pk; delete attributes.sk; return attributes; }
  test("watermark upsert expression always sets updatedAt", () => {
    const item = toWatermarkItem(cursor()); const expression = buildSetExpression(attributesOf(item)); equal(expression.ExpressionAttributeValues[":updatedAt"], writtenAt); match(expression.UpdateExpression, /#updatedAt = :updatedAt/); match(expression.UpdateExpression, /#createdAt = if_not_exists\(#createdAt, :updatedAt\)/);
    equal(item.pk, "INGEST#F2"); equal(item.sk, "WATERMARK");
  });
  test("watermark falls back to lastRunAt when updatedAt is blank", () => { const item = toWatermarkItem(cursor({ updatedAt: "  ", lastRunAt: writtenAt })); const expression = buildSetExpression(attributesOf(item)); equal(expression.ExpressionAttributeValues[":updatedAt"], writtenAt); });
  test("saveWatermark and other ingest upserts send updatedAt", async () => {
    const updates: UpdateCommand["input"][] = []; const client = { send: async (command: unknown) => { if (command instanceof GetCommand) return {}; if (command instanceof UpdateCommand) { updates.push(command.input); return {}; } throw new Error("Unexpected DynamoDB command"); } } as unknown as DynamoDBDocumentClient;
    const repo = createDynamoRepository({ tableName: "candate-voter", client }); await repo.saveWatermark(cursor());
    const page: FetchedForm2Page = { page: 1, pages: 1, perPage: 100, results: [ { candidate_id: "H4CA12019", candidate_first_name: "Jane", candidate_last_name: "Doe", candidate_office: "H", candidate_party: "DEM", candidate_district: "12", election_state: "CA", election_year: "2026", file_number: 1, load_timestamp: "2026-01-01 00:00:00", pdf_url: "https://docquery.fec.gov/pdf/1.pdf" } ], };
    await runIngest({ repo, fec: { async *iterateForm2() { yield page; } }, now: () => new Date(writtenAt) }); assert.ok(updates.length >= 4); for (const update of updates) { const updatedAt = update.ExpressionAttributeValues?.[":updatedAt"]; equal(typeof updatedAt, "string"); assert.ok(updatedAt && String(updatedAt).length > 0); }
    const watermarkWrites = updates.filter((update) => update.Key?.pk === "INGEST#F2" && update.Key?.sk === "WATERMARK"); assert.ok(watermarkWrites.length >= 2);
    for (const update of watermarkWrites) { equal(update.ExpressionAttributeValues?.[":updatedAt"], writtenAt); equal(update.ExpressionAttributeValues?.[":entityType"], "ingestWatermark"); }
  });
});

describe("Rate limits", () => {
  const now = Date.parse("2026-11-20T23:59:59Z");
  test("shared counters ignore spoofed hops and share one daily bucket across endpoints", async () => {
    const hits = new Map<string, number>(); const env = { CANDATE_CHAT_RATE_LIMIT: "1", CANDATE_AI_DAILY_CAP: "1" };
    const first = createAiLimits(env, { async send({ input }) { equal(input.TableName, "candate-voter-users"); equal(input.ReturnValues, "UPDATED_NEW"); const key = `${input.Key?.pk}/${input.Key?.sk}`; const count = (hits.get(key) ?? 0) + 1; hits.set(key, count); return { Attributes: { hits: count } }; } });
    const address = (spoofed: string) => trustedClientAddress(new Request("https://example.com", { headers: { "x-forwarded-for": `${spoofed}, 118.108.78.0, 64.252.67.70` } })); equal(address("192.0.2.1"), "118.108.78.0"); deepEqual(await first.perIp.take(address("192.0.2.1"), now), { ok: true });
    deepEqual(await first.perIp.take(address("192.0.2.2"), now), { ok: false, retryAfterSeconds: 1 }); deepEqual(await first.daily.take("chat", now), { ok: true }); deepEqual(await first.daily.take("compare", now), { ok: false, retryAfterSeconds: 1 }); equal(hits.get("LIMIT#ai#daily/2026-11-20"), 2);
    deepEqual(await first.daily.take("compare", now + 1000), { ok: true });
  });
  test("DynamoDB failures allow per-IP traffic and block model traffic", async () => { const limits = createAiLimits({}, { async send() { throw new Error("unavailable"); } }); deepEqual(await limits.perIp.take("unknown", now), { ok: true }); deepEqual(await limits.daily.take("daily", now), { ok: false, retryAfterSeconds: 1 }); });
  test("counter writes time out even when DynamoDB ignores the abort", { timeout: 2_500 }, async () => {
    const signals: AbortSignal[] = []; const limits = createAiLimits({}, { send(_command, { abortSignal }) { signals.push(abortSignal); return new Promise(() => {}); } }); deepEqual(await Promise.all([limits.perIp.take("unknown", now), limits.daily.take("daily", now)]), [{ ok: true }, { ok: false, retryAfterSeconds: 1 }]);
    deepEqual(signals.map((signal) => signal.aborted), [true, true]);
  });
});

test("race and candidate items use the single-table keys", () => {
  const race: Race = { raceId: "2026-house-CA-07", office: "house", cycle: 2026, state: "CA", district: "07", title: "U.S. House, California District 7", jurisdiction: "California District 7", sourceUrl: "https://www.fec.gov/data/candidates/?election_year=2026&office=H", updatedAt: "2026-10-26T00:00:00.000Z" };
  const raceItem = toRaceItem(race); checkFields(raceItem, { pk: "RACE#2026-house-CA-07", sk: "META", gsi1pk: "CYCLE#2026", gsi1sk: "house#CA#07#2026-house-CA-07" });
  const candidate: Candidate = { candidateId: "H4CA12019", raceId: race.raceId, displayName: "Jane Doe", nameAsFiled: "DOE, JANE", office: "house", partyAffiliation: "DEM", fecCandidateId: "H4CA12019", sourceUrl: "https://www.fec.gov/data/candidate/H4CA12019/", sourceLoadedAt: "2026-01-02 03:04:05", updatedAt: race.updatedAt };
  const candidateItem = toCandidateItem(candidate); checkFields(candidateItem, { pk: "CAND#H4CA12019", gsi1pk: "RACE#2026-house-CA-07", gsi1sk: "CAND#H4CA12019" }); equal("score" in candidateItem, false);
});
