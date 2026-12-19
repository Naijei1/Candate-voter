import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import { checkFields, cases, makeRace, makeCandidate, memoryRepo, withRepo } from "./harness";
import { HOUSE_SEATS, HOUSE_SEATS_TOTAL, canonicalRaceId } from "../src/lib/data/at-large";
import { consolidatePresidentialDuplicates } from "../src/lib/data/consolidate";
import { houseCoverageForRaces } from "../src/lib/data/coverage";
import { fromRaceItem, buildSetExpression, toWatermarkItem, toCandidateItem, toRaceItem } from "../src/lib/data/mappers";
import { planPresidentialDuplicates } from "../src/lib/data/dedupe";
import { normalizePersonName } from "../src/lib/data/names";
import { loadPublicCandidates, loadVisibleCandidates, loadVisibleRace, visibleRaces } from "../src/lib/data/view";
import { answerAlignment } from "../src/lib/chat/pipeline";
import { executeChatTool } from "../src/lib/chat/tools";
import { type Candidate, type Filing, type Race, type IngestWatermark } from "../src/lib/types";
import { memoizeRead } from "../src/lib/cache/memo";
import { GetCommand, UpdateCommand, type DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { createDynamoRepository, DEFAULT_TABLE_NAME, tableNameFromEnv } from "../src/lib/data/repository";
import { runIngest } from "../src/lib/ingest/run";
import { type FetchedForm2Page } from "../src/lib/finance/client";
import { trustedClientAddress } from "../src/lib/chat/rate-limit";
import { createAiLimits } from "../src/lib/limits/dynamo-limit";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { listRacesForCycles, racesByOffice, sortCandidates, sortFilings } from "../src/lib/data/read";
import { retry } from "../src/lib/core/async";
import { numberFromEnv } from "../src/lib/core/env";
import { fetchJson, HttpError } from "../src/lib/core/http";
import { pageMeta } from "../src/lib/core/meta";
import { httpsUrl, upgradeHttpUrl } from "../src/lib/core/text";

describe("Records", () => {
  const updatedAt = "2026-10-26T05:00:00.000Z"; function race(partial: Pick<Race, "raceId" | "office" | "cycle" | "title"> & Partial<Race>): Race { return makeRace({ sourceUrl: "https://www.fec.gov/data/candidates/?district=01", updatedAt, ...partial }); }
  function candidate( partial: Pick<Candidate, "candidateId" | "displayName" | "raceId" | "office"> & Partial<Candidate> ): Candidate { return makeCandidate({ nameAsFiled: partial.displayName, partyAffiliation: "REP", sourceUrl: null, sourceLoadedAt: "2026-10-01 00:00:00", updatedAt, ...partial }); }
  cases("normalize person name", [ ["CYRUS SAJNA", "Cyrus Sajna"], ["James n/a Athans", "James Athans"], ["N/A", null], ["JJ JOHNSON", "JJ Johnson"], ["Byron D.A. Ivey", "Byron D.A. Ivey"], ["Deja Maria Golden", "Deja Maria Golden"], ["O'BRIEN", "O'Brien"] ], ([input, expected]) => equal(normalizePersonName(input), expected));
  test("house seat totals and Wyoming aliases", () => {
    const total = Object.values(HOUSE_SEATS).reduce((sum, seats) => sum + seats, 0); equal(total, HOUSE_SEATS_TOTAL); equal(HOUSE_SEATS_TOTAL, 435); equal(canonicalRaceId("2026-house-WY-01"), "2026-house-WY-00"); equal(canonicalRaceId("2026-house-MT-01"), "2026-house-MT-01"); equal(canonicalRaceId("2026-senate-WY"), "2026-senate-WY");
  });
  test("fromRaceItem keeps empty stubs and ignores a false flag", () => {
    const stub = fromRaceItem({ entityType: "race", raceId: "2026-house-KY-01", office: "house", cycle: 2026, state: "KY", district: "01", title: "U.S. House, Kentucky District 1", jurisdiction: "Kentucky District 1", sourceUrl: null, updatedAt: null, empty: true }); equal(stub?.empty, true); equal(stub?.updatedAt, null);
    equal(stub?.raceId, "2026-house-KY-01");
    const filed = fromRaceItem({ entityType: "race", raceId: "2026-house-KY-06", office: "house", cycle: 2026, state: "KY", district: "06", title: "U.S. House, Kentucky District 6", jurisdiction: "Kentucky District 6", sourceUrl: "https://www.fec.gov/data/elections/", updatedAt: updatedAt, empty: false });
    equal(filed?.empty, undefined); equal(Object.prototype.hasOwnProperty.call(filed, "empty"), false);
  });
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
  test("chat coverage tool reports filings so far", async () => {
    const repo = await withRepo([ race({ raceId: "2026-house-WY-00", office: "house", cycle: 2026, state: "WY", district: "00", title: "U.S. House, Wyoming at-large" }) ]);
    const result = await executeChatTool( "get_coverage", { cycle: 2026, state: "WY" }, { repo, env: {}, now: new Date("2026-10-26T12:00:00.000Z"), root: "https://voter.example" } ); equal(result.ok, true); if (!result.ok) return; equal(result.content.filingsSoFarOnly, true);
    deepEqual(result.content.house, [{ cycle: 2026, state: "WY", districtsWithFilings: 1, districtsTotal: 1 }]); const blocked = await executeChatTool( "list_races", { office: "senate", cycle: 2026 }, { repo, env: {}, now: new Date("2026-10-26T12:00:00.000Z"), root: "https://voter.example" } ); equal(blocked.ok, false);
    if (blocked.ok) return; match(blocked.message, /state/i);
  });
  test("same-name senate filings collapse to one row and name each party once", async () => {
    const repo = await withRepo([ race({ raceId: "2026-senate-NY", office: "senate", cycle: 2026, state: "NY", title: "U.S. Senate, New York", jurisdiction: "New York" }) ]); const parties = ["REP", "REP", "REP", "REP", "WRI", "WRI", "WRI", "WRI"];
    for (let index = 0; index < parties.length; index += 1) {
      const candidateId = `S6NY0000${index + 1}`;
      await repo.upsertCandidate( candidate({ candidateId, displayName: index % 2 === 0 ? "GAVIN SOLOMON" : "Gavin Solomon", raceId: "2026-senate-NY", office: "senate", partyAffiliation: parties[index] ?? "REP", sourceUrl: `https://www.fec.gov/data/candidate/${candidateId}/`, sourceLoadedAt: index === 3 ? "2026-10-20 00:00:00" : "2026-10-01 00:00:00" }), );
    }
    await repo.upsertCandidate( candidate({ candidateId: "S6NY00999", displayName: "Maria Chen", raceId: "2026-senate-NY", office: "senate", partyAffiliation: "DEM" }) ); await repo.upsertCandidate(candidate({ candidateId: "S6NY00111", displayName: "Cher", raceId: "2026-senate-NY", office: "senate" }));
    await repo.upsertCandidate(candidate({ candidateId: "S6NY00112", displayName: "CHER", raceId: "2026-senate-NY", office: "senate" })); const visible = await loadPublicCandidates(repo, "2026-senate-NY"); const names = visible.map((item) => item.displayName); equal(names.filter((name) => name === "Gavin Solomon").length, 1);
    equal(names.filter((name) => name === "Cher").length, 2); equal(names.includes("Maria Chen"), true); const solomon = visible.find((item) => item.displayName === "Gavin Solomon"); equal(solomon?.candidateId, "S6NY00004"); equal(solomon?.partyCode, "REP"); equal(solomon?.alternateFilings.length, 7);
    const note = solomon?.multiFilingNote ?? ""; equal(note.includes("Republican"), true); equal(note.includes("Write-in"), true); equal((note.match(/Republican/g) ?? []).length, 1); equal((note.match(/Write-in/g) ?? []).length, 1); match(note, /S6NY00001/); match(note, /S6NY00008/);
    const ctx = { repo, env: {}, now: new Date("2026-10-26T12:00:00.000Z"), root: "https://voter.example" }; const listed = await executeChatTool("get_race", { raceId: "2026-senate-NY" }, ctx); equal(listed.ok, true); if (!listed.ok) return;
    const candidates = listed.content.candidates as Array<{ displayName: string; alternateFilings?: Array<{ sourceUrl: string | null }>; }>; equal(candidates.filter((item) => item.displayName === "Gavin Solomon").length, 1); const row = candidates.find((item) => item.displayName === "Gavin Solomon");
    equal(row?.alternateFilings?.some((filing) => filing.sourceUrl?.includes("S6NY00008")), true); const alignment = await answerAlignment({ request: { message: "Whose views align with mine?", raceId: "2026-senate-NY" }, ctx }); equal("unavailable" in alignment, false); if ("unavailable" in alignment) return;
    equal((alignment.answer_markdown.match(/Gavin Solomon/g) ?? []).length, 1); match(alignment.answer_markdown, /multiple FEC ids/);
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

test("aliases every attribute, including reserved words", () => {
  const expression = buildSetExpression({ state: "CA", updatedAt: "2026-10-26T00:00:00.000Z", partyAffiliation: null }); match(expression.UpdateExpression, /#state = :state/); equal(expression.UpdateExpression.includes(" state ="), false); match(expression.UpdateExpression, /if_not_exists\(#createdAt, :updatedAt\)/);
  equal(expression.ExpressionAttributeNames["#state"], "state"); equal(expression.ExpressionAttributeValues[":partyAffiliation"], null);
});
test("race and candidate items use the single-table keys", () => {
  const race: Race = { raceId: "2026-house-CA-07", office: "house", cycle: 2026, state: "CA", district: "07", title: "U.S. House, California District 7", jurisdiction: "California District 7", sourceUrl: "https://www.fec.gov/data/candidates/?election_year=2026&office=H", updatedAt: "2026-10-26T00:00:00.000Z" };
  const raceItem = toRaceItem(race); checkFields(raceItem, { pk: "RACE#2026-house-CA-07", sk: "META", gsi1pk: "CYCLE#2026", gsi1sk: "house#CA#07#2026-house-CA-07" });
  const candidate: Candidate = { candidateId: "H4CA12019", raceId: race.raceId, displayName: "Jane Doe", nameAsFiled: "DOE, JANE", office: "house", partyAffiliation: "DEM", fecCandidateId: "H4CA12019", sourceUrl: "https://www.fec.gov/data/candidate/H4CA12019/", sourceLoadedAt: "2026-01-02 03:04:05", updatedAt: race.updatedAt };
  const candidateItem = toCandidateItem(candidate); checkFields(candidateItem, { pk: "CAND#H4CA12019", gsi1pk: "RACE#2026-house-CA-07", gsi1sk: "CAND#H4CA12019" }); equal("score" in candidateItem, false);
});

test("table name defaults to candate-voter when unset or blank", () => { equal(DEFAULT_TABLE_NAME, "candate-voter"); equal(tableNameFromEnv({}), "candate-voter"); equal(tableNameFromEnv({ CANDATE_TABLE_NAME: undefined }), "candate-voter"); equal(tableNameFromEnv({ CANDATE_TABLE_NAME: "   " }), "candate-voter"); });
test("an explicit table name is trimmed and used as-is", () => { equal(tableNameFromEnv({ CANDATE_TABLE_NAME: "  other-table  " }), "other-table"); });
test("repository creation does not require CANDATE_TABLE_NAME", () => {
  const previous = process.env.CANDATE_TABLE_NAME; delete process.env.CANDATE_TABLE_NAME;
  try { const repo = createDynamoRepository(); equal(typeof repo.getRace, "function"); equal(tableNameFromEnv(), "candate-voter"); } finally { if (previous === undefined) delete process.env.CANDATE_TABLE_NAME; else process.env.CANDATE_TABLE_NAME = previous; }
});

describe("Read index", () => {
  const updatedAt = "2026-10-26T05:00:00.000Z"; function race(partial: Pick<Race, "raceId" | "office" | "cycle" | "title"> & Partial<Race>): Race { return makeRace({ sourceUrl: "https://www.fec.gov/data/candidates/", updatedAt, ...partial }); }
  function candidate(partial: Pick<Candidate, "candidateId" | "displayName" | "partyAffiliation">): Candidate { return makeCandidate({ sourceUrl: null, sourceLoadedAt: null, updatedAt, ...partial }); }
  test("listRacesForCycles fills even-year ballots and omits empty odd years", async () => {
    const repo = new MemoryVoterRepository(); const bare = await listRacesForCycles(repo, [2026, 2027, 2028]); deepEqual(bare.map((group) => group.cycle), [2026, 2028]); equal(bare[0]?.races.some((item) => item.raceId === "2026-senate-NY"), false);
    await repo.upsertRace( race({ raceId: "2026-senate-CA", office: "senate", cycle: 2026, title: "U.S. Senate, California", state: "CA", jurisdiction: "California" }) ); await repo.upsertRace(race({ raceId: "2028-president", office: "president", cycle: 2028, title: "President" }));
    const groups = await listRacesForCycles(repo, [2026, 2027, 2028]); deepEqual(groups.map((group) => group.cycle), [2026, 2028]); deepEqual(racesByOffice(groups[0]?.races ?? []).map((group) => group.office), ["senate", "house"]); const storedSenate = groups[0]?.races.find((item) => item.raceId === "2026-senate-CA");
    equal(storedSenate?.empty, undefined); equal(groups[1]?.races.some((item) => item.raceId === "2028-president" && item.empty !== true), true);
  });
  test("candidates sort by display name and filings by load time, not by party", () => {
    const sorted = sortCandidates([ candidate({ candidateId: "S8CA00002", displayName: "Zoe Nguyen", partyAffiliation: "DEM" }), candidate({ candidateId: "S8CA00001", displayName: "Ada Klein", partyAffiliation: "REP" }) ]); deepEqual(sorted.map((item) => item.displayName), ["Ada Klein", "Zoe Nguyen"]);
    const filings: Filing[] = [ { filingId: "1", candidateId: "S8CA00001", raceId: "2026-senate-CA", formType: "F2", fecFilingId: "1", imageNumber: null, filedAt: null, fecLoadTimestamp: "2026-10-01 00:00:00", sourceUrl: "https://docquery.fec.gov/cgi-bin/fecimg/?1", retrievedAt: updatedAt, updatedAt }, { filingId: "2", candidateId: "S8CA00001", raceId: "2026-senate-CA", formType: "F2", fecFilingId: "2", imageNumber: null, filedAt: "2026-10-02T00:00:00.000Z", fecLoadTimestamp: "2026-10-02 00:00:00", sourceUrl: "https://docquery.fec.gov/cgi-bin/fecimg/?2", retrievedAt: updatedAt, updatedAt }, ];
    deepEqual(sortFilings(filings).map((filing) => filing.filingId), ["2", "1"]); equal(filings[0]?.filedAt, null);
  });
});

cases("positive numeric settings", [ [" 15.9 ", 15], ["", undefined], ["Infinity", undefined], ["0", undefined], ["-1", undefined] ], ([value, expected]) => equal(numberFromEnv(value), expected));
test("public links require HTTPS while the Congress importer upgrades HTTP", () => { const source = "http://example.org/member"; equal(httpsUrl(source), null); equal(upgradeHttpUrl(source), "https://example.org/member"); equal(upgradeHttpUrl("file:///tmp/member"), null); });
test("an HTTP retry preserves the response error and stops at its budget", async () => {
  const waits: number[] = []; let requests = 0;
  await assert.rejects( retry( () => fetchJson("https://example.org", { fetchImpl: async () => { requests++; return Response.json({ message: "Try   later" }, { status: 503 }); } }), { tries: 3, backoff: (attempt) => attempt * 100, sleep: async (ms) => { waits.push(ms); } } ), (error) => error instanceof HttpError && error.status === 503 && error.message === "HTTP 503: Try later", );
  equal(requests, 3); deepEqual(waits, [100, 200]);
});
test("canonical paths preserve page-specific metadata", () => { const metadata = pageMeta({ path: "/states/ky", title: "Kentucky", robots: { index: false } }); equal(metadata.alternates?.canonical, "/states/ky"); deepEqual(metadata.robots, { index: false }); equal(metadata.title, "Kentucky"); });
