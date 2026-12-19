import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { runIngest } from "../src/lib/ingest/run";
import { type FetchedForm2Page } from "../src/lib/finance/client";
import { type FecForm2Filing } from "../src/lib/finance/types";
import { defineIngest } from "../src/lib/ingest/define-ingest";
import { nextWatermark } from "../src/lib/ingest/watermark";
import { cycleCalendar, isMidtermCycle, isPresidentialElectionYear } from "../src/lib/data/calendar";
import { cyclesFromEnv, defaultCycles, formatCycleList, parseCycle, resolveCycle } from "../src/lib/data/cycles";
import { congressionalDistricts } from "../src/lib/geo/congressional-district";
import { emptyPlace, placeSearch, sanitizePlace } from "../src/lib/place/selection";
import { parseFollowType } from "../src/lib/users/follows";
import { checkFields } from "./harness";
import { handler as ingestWorker } from "../workers/fec-ingest/app";
import { handler as totalsWorker } from "../workers/fec-totals/app";

const older: FecForm2Filing = { candidate_id: "H4CA12019", candidate_first_name: "Jane", candidate_last_name: "Doe", candidate_office: "H", candidate_party: "DEM", candidate_district: "12", election_state: "CA", election_year: "2026", file_number: 1, load_timestamp: "2026-01-01 00:00:00", pdf_url: "https://docquery.fec.gov/pdf/1.pdf" };
const newer: FecForm2Filing = { ...older, candidate_first_name: "Janet", candidate_party: "IND", file_number: 2, load_timestamp: "2026-02-01 00:00:00" };
function client(pages: FetchedForm2Page[]) { return { async *iterateForm2() { for (const page of pages) yield page; } }; }
test("upserts filings idempotently and does not regress a newer candidate", async () => {
  const repo = new MemoryVoterRepository(); const now = new Date("2026-10-26T05:00:00.000Z"); const pages: FetchedForm2Page[] = [{ page: 1, pages: 1, perPage: 100, results: [older, newer] }]; const first = await runIngest({ repo, fec: client(pages), now: () => now, dryRun: true });
  checkFields(first, { filingsUpserted: 2, candidatesApplied: 2, racesTouched: 1 }); deepEqual(first.cyclesTouched, [2026]); equal(first.watermark, "2026-02-01 00:00:00"); const candidate = await repo.getCandidate("H4CA12019"); equal(candidate?.displayName, "Janet Doe"); equal(candidate?.partyAffiliation, "IND");
  const filings = await repo.listFilingsForCandidate("H4CA12019"); deepEqual(filings.map((filing) => filing.filingId), ["1", "2"]); const races = await repo.listRacesByCycle(2026); equal(races[0]?.raceId, "2026-house-CA-12"); equal(races[0]?.sourceUrl?.includes("fec.gov"), true);
  const second = await runIngest({ repo, fec: client([{ page: 1, pages: 1, perPage: 100, results: [older] }]), now: () => now, minLoadTimestamp: "2026-01-01 00:00:00" }); checkFields(second, { candidatesApplied: 0, candidatesKeptNewer: 1, filingsUpserted: 1 }); const after = await repo.getCandidate("H4CA12019");
  equal(after?.displayName, "Janet Doe"); equal(after?.partyAffiliation, "IND"); equal((await repo.listFilingsForCandidate("H4CA12019")).length, 2); equal((await repo.getWatermark())?.lastLoadTimestamp, "2026-02-01 00:00:00");
});
test("presidential filings for the same person share one candidate id", async () => {
  const repo = new MemoryVoterRepository(); const base = { candidate_office: "P", candidate_party: "REP", election_year: 2028, load_timestamp: "2026-05-01 00:00:00" };
  await runIngest({ repo, fec: client([ { page: 1, pages: 1, perPage: 100, results: [ { ...base, candidate_id: "P80009640", candidate_first_name: "CYRUS", candidate_last_name: "SAJNA", file_number: 11 }, { ...base, candidate_id: "P00006890", candidate_name: "SAJNA, CYRUS", file_number: 12, load_timestamp: "2026-05-02 00:00:00" } ] } ]), now: () => new Date("2026-10-26T05:00:00.000Z"), });
  const candidates = await repo.listCandidatesForRace("2028-president"); deepEqual(candidates.map((candidate) => candidate.candidateId), ["P80009640"]); equal(candidates[0]?.displayName, "Cyrus Sajna"); const filings = await repo.listFilingsForCandidate("P80009640");
  deepEqual(filings.map((filing) => filing.filingId).sort(), ["11", "12"]); equal(await repo.getCandidate("P00006890"), null);
});
test("records a skip and still advances the cursor past it", async () => {
  const repo = new MemoryVoterRepository(); const summary = await runIngest({ repo, fec: client([ { page: 1, pages: 1, perPage: 100, results: [{ file_number: 5, load_timestamp: "2026-04-01 00:00:00", candidate_office: "X" }] } ]), now: () => new Date("2026-10-26T05:00:00.000Z") }); equal(summary.skipped, 1);
  equal(summary.skipReasons["unsupported-office"], 1); equal(summary.filingsUpserted, 0); equal(summary.watermark, "2026-04-01 00:00:00"); const watermark = await repo.getWatermark(); equal(watermark?.lastStatus, "success"); equal(watermark?.source, "fec-efile-form2"); equal(watermark?.updatedAt, "2026-10-26T05:00:00.000Z");
});
test("state filtering stores Kentucky filings and advances past out-of-state rows", async () => {
  const repo = new MemoryVoterRepository(); const kentucky = { ...older, candidate_id: "H4KY01019", election_state: "KY", candidate_district: "01" }; const summary = await runIngest({ repo, states: new Set(["KY"]), fec: client([{ page: 1, pages: 1, perPage: 100, results: [kentucky, newer] }]) }); equal(summary.filingsUpserted, 1);
  equal(summary.skipReasons.state_filtered, 1); equal(summary.watermark, newer.load_timestamp); deepEqual((await repo.listRacesByCycle(2026)).map((race) => race.state), ["KY"]);
});

test("a transient batch failure retries before the page checkpoint", async () => {
  const events: string[] = [];
  const metrics = await defineIngest({ pages: [[1, 2, 3], [4]], rows: page => page, batchSize: 2, maxPages: 1, retryWrites: { tries: 2, backoff: attempt => attempt * 100, sleep: async ms => { events.push(`wait ${ms}`); }, }, async writeBatch(batch) { events.push(batch.join(",")); if (events.length === 1) throw new Error("retry"); }, async checkpoint() { events.push("saved"); }, });
  deepEqual(events, ["1,2", "wait 100", "1,2", "3", "saved"]); deepEqual(metrics, { pages: 1, rows: 3, batches: 2, partial: false });
});
test("a failed page leaves the previous checkpoint intact", async () => { let cursor = 0; await assert.rejects(defineIngest({ pages: [1, 2], rows: page => [page], async writeBatch([row]) { if (row === 2) throw new Error("write failed"); }, async checkpoint(page) { cursor = page; }, }), /write failed/); equal(cursor, 1); });

test("a short page advances through the latest timestamp", () => { equal( nextWatermark({ current: "2026-01-01 00:00:00", timestamps: ["2026-01-01 00:00:00", "2026-01-02 00:00:00"], pageIsFull: false }), "2026-01-02 00:00:00" ); });
test("a full page does not consume a timestamp that may continue", () => { equal( nextWatermark({ current: null, timestamps: ["2026-01-01 00:00:01", "2026-01-01 00:00:02", "2026-01-01 00:00:02"], pageIsFull: true }), "2026-01-01 00:00:01" ); });
test("a full page of one timestamp does not move the cursor", () => { equal( nextWatermark({ current: "2026-01-01 00:00:00", timestamps: ["2026-01-01 00:00:00", "2026-01-01 00:00:00"], pageIsFull: true }), "2026-01-01 00:00:00" ); });

describe("Election cycles", () => {
  const now = new Date("2026-10-26T12:00:00.000Z"); test("default cycle window covers the previous year through six years ahead", () => { deepEqual(defaultCycles(now), [2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032]); });
  test("CANDATE_CYCLES overrides the window and drops years outside 1980–2100", () => { deepEqual(cyclesFromEnv({ CANDATE_CYCLES: "2028, 2026, nope, 1979, 2101, 2026" }, now), [2026, 2028]); });
  test("an empty CANDATE_CYCLES value keeps the default window", () => { deepEqual(cyclesFromEnv({ CANDATE_CYCLES: "  " }, now), defaultCycles(now)); });
  test("parseCycle accepts the same year range as CANDATE_CYCLES", () => { equal(parseCycle(" 2026 "), 2026); equal(parseCycle("1979"), null); equal(parseCycle("2101"), null); equal(parseCycle("2026.5"), null); equal(parseCycle("nope"), null); });
  test("resolveCycle prefers the requested year, then the current UTC year", () => {
    const cycles = [2025, 2026, 2027, 2028]; equal(resolveCycle(cycles, "2028", now), 2028); equal(resolveCycle(cycles, "1999", now), 2026); equal(resolveCycle(cycles, undefined, now), 2026); equal(resolveCycle([], "2026", now), null); equal(resolveCycle([2024, 2030], undefined, now), 2024);
  });
  test("formatCycleList collapses a contiguous span", () => { equal(formatCycleList([]), "none"); equal(formatCycleList([2026]), "2026"); equal(formatCycleList([2028, 2026, 2027]), "2026–2028"); equal(formatCycleList([2026, 2028]), "2026, 2028"); });
  test("midterm cycles have no presidential general election", () => {
    equal(isPresidentialElectionYear(2028), true); equal(isPresidentialElectionYear(2024), true); equal(isMidtermCycle(2026), true); equal(isMidtermCycle(2022), true); equal(isMidtermCycle(2028), false); equal(isMidtermCycle(2025), false); deepEqual(cycleCalendar(2026).onBallot, ["senate", "house"]);
    equal(cycleCalendar(2026).presidentialGeneralElection, false); match(cycleCalendar(2026).note ?? "", /out-of-cycle/); deepEqual(cycleCalendar(2028).onBallot, ["president", "senate", "house"]); equal(cycleCalendar(2028).note, null);
  });
});

test("a selected place never keeps a street address", () => {
  const place = sanitizePlace({ state: "ky", year: "2026", zip: "40502", district: "06", address: "100 Main St", street: "100 Main St" }); deepEqual(place, { state: "KY", year: 2026, zip: "40502", district: "06" }); equal(placeSearch(place).includes("Main"), false); equal(JSON.stringify(emptyPlace()).includes("address"), false);
});
test("census district codes are read without the matched address", () => {
  const districts = congressionalDistricts({ result: { addressMatches: [ { matchedAddress: "100 MAIN ST", geographies: { "120th Congressional Districts": [{ CD120: "06" }] } }, { geographies: { "120th Congressional Districts": [{ CD120: "06" }] } } ] } }); deepEqual(districts, ["06", "06"]);
});
test("issue follows are recognized", () => { equal(parseFollowType("issue"), "issue"); });
for (const [name, worker] of Object.entries({ ingestWorker, totalsWorker })) test(`${name} exports a handler`, () => assert.equal(typeof worker, "function"));
