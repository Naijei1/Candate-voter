import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import { checkFields, cases, makeCandidate, makeRace, withRepo, memoryRepo } from "./harness";
import { FecApiError, FecClient } from "../src/lib/finance/client";
import { mapCandidateCycleTotal, mapCommitteeReport, mapScheduleEByCandidate } from "../src/lib/finance/map";
import { fecImagePdf } from "../src/lib/finance/model";
import { candidateStatesFromEnv } from "../src/lib/data/states";
import { runTotalsIngest } from "../src/lib/finance/ingest";
import { type Race, type Candidate } from "../src/lib/types";
import { buildRaceId, mapForm2Filing } from "../src/lib/finance/map-form2";
import { type FecForm2Filing } from "../src/lib/finance/types";

const context = { raceId: "2026-senate-KY", name: "Booker, Charles", committeeId: "C00929208", committeeName: "BOOKER FOR THE COMMONWEALTH", updatedAt: "2026-11-02T00:00:00.000Z" };
test("cycle totals keep cash, debts, and the filing image separate from outside spending", () => {
  const direct = mapCandidateCycleTotal( { candidate_id: "S6KY00385", cycle: 2026, receipts: 1936323.82, disbursements: 1632724.93, last_cash_on_hand_end_period: 303598.89, last_debts_owed_by_committee: 130576.87, coverage_start_date: "2025-10-01T00:00:00", coverage_end_date: "2026-10-14T00:00:00", last_beginning_image_number: "202610229941012642" }, context, );
  assert.ok(direct); checkFields(direct, { scope: "cycle", cashOnHand: 303598.89, debts: 130576.87, sourceLabel: "FEC filing" }); equal(fecImagePdf("202610229941012642"), "https://docquery.fec.gov/pdf/642/202610229941012642/202610229941012642.pdf");
  const outside = mapScheduleEByCandidate( { candidate_id: "S6KY00385", committee_id: "C00489252", committee_name: "NEW POWER PAC", support_oppose_indicator: "S", total: 3427.87, count: 2, cycle: 2026 }, { raceId: context.raceId, candidateName: context.name, updatedAt: context.updatedAt } ); assert.ok(outside);
  equal(outside.total, 3427.87); equal("receipts" in outside, false); assert.notEqual(direct.receipts, (direct.receipts ?? 0) + outside.total);
});
test("an amended report is skipped and period receipts stay separate from the cycle total", () => {
  const cycle = mapCandidateCycleTotal( { candidate_id: "S6KY00385", cycle: 2026, receipts: 100, disbursements: 40, cash_on_hand_end_period: 10, debts_owed_by_committee: 2, coverage_start_date: "2025-01-01", coverage_end_date: "2026-09-30" }, context );
  const stale = mapCommitteeReport( { most_recent: false, cycle: 2026, committee_id: "C00929208", total_receipts_period: 999, coverage_end_date: "2026-10-14" }, { ...context, candidateId: "S6KY00385" } );
  const period = mapCommitteeReport( { most_recent: true, cycle: 2026, committee_id: "C00929208", file_number: 2037626, total_receipts_period: "25.50", total_disbursements_period: 10, cash_on_hand_end_period: 8, debts_owed_by_committee: 1, coverage_start_date: "2026-10-01", coverage_end_date: "2026-10-14", pdf_url: "https://docquery.fec.gov/pdf/642/202610229941012642/202610229941012642.pdf", }, { ...context, candidateId: "S6KY00385" }, );
  equal(stale, null); assert.ok(cycle && period); equal(cycle.receipts, 100); equal(period.receipts, 25.5);
});
test("totals ingest writes direct and outside rows without combining them", async () => {
  const repo = memoryRepo(); const race: Race = { raceId: "2026-senate-KY", office: "senate", cycle: 2026, state: "KY", district: null, title: "U.S. Senate, Kentucky", jurisdiction: "Kentucky", sourceUrl: null, updatedAt: "2026-11-02T00:00:00.000Z" };
  const candidate: Candidate = { candidateId: "S6KY00385", raceId: race.raceId, displayName: "Charles Booker", nameAsFiled: "BOOKER, CHARLES", office: "senate", partyAffiliation: "DEM", fecCandidateId: "S6KY00385", sourceUrl: null, sourceLoadedAt: null, updatedAt: "2026-11-02T00:00:00.000Z" }; await repo.upsertRace(race);
  await repo.upsertCandidate(candidate); await repo.upsertRace({ ...race, raceId: "2026-senate-OH", state: "OH" }); await repo.upsertCandidate({ ...candidate, raceId: "2026-senate-OH", candidateId: "S6OH00385", fecCandidateId: "S6OH00385" });
  const summary = await runTotalsIngest({ repo, cycles: [2026], states: candidateStatesFromEnv(" ky, tn "), now: () => new Date("2026-11-02T12:00:00.000Z"), fec: { async getCandidateTotals(id) {
    equal(id, candidate.fecCandidateId); return { candidate_id: "S6KY00385", cycle: 2026, receipts: 100, disbursements: 40, cash_on_hand_end_period: 10, debts_owed_by_committee: 2, coverage_end_date: "2026-09-30" };
  }, async getCandidateCommittees() {
    return [{ committee_id: "C00929208", name: "BOOKER FOR THE COMMONWEALTH", designation: "P" }];
  }, async *iterateCommitteeReports() {
    yield [ { most_recent: false, cycle: 2026, committee_id: "C00929208", total_receipts_period: 999, coverage_end_date: "2026-03-31", file_number: 1 }, { most_recent: true, cycle: 2026, committee_id: "C00929208", total_receipts_period: 15, coverage_end_date: "2026-03-31", file_number: 2, pdf_url: "https://docquery.fec.gov/pdf/example.pdf" }, ];
  }, async getScheduleEByCandidate() {
    return [{ candidate_id: "S6KY00385", committee_id: "C00489252", committee_name: "NEW POWER PAC", support_oppose_indicator: "S", total: 9, cycle: 2026, count: 1 }];
  }, }, });
  checkFields(summary, { directUpserted: 1, periodsUpserted: 1, outsideUpserted: 1 }); const stored = await repo.listFinance(2026); equal(stored.direct.find((row) => row.scope === "cycle")?.receipts, 100); equal(stored.outside[0]?.total, 9);
  equal(stored.direct.filter((row) => row.scope === "cycle").reduce((sum, row) => sum + (row.receipts ?? 0), 0), 100); const mark = await repo.getTotalsWatermark(); equal(mark?.source, "fec-totals"); equal(mark?.lastStatus, "success"); equal(mark?.cursorCandidateId, null);
});
function financeRepo() {
  const { raceId, updatedAt } = context; const race = makeRace({ raceId, updatedAt, office: "senate", cycle: 2026, state: "KY", title: "U.S. Senate, Kentucky", jurisdiction: "Kentucky", sourceUrl: null });
  const candidates = ["S6KY00001", "S6KY00002"].map((id) => makeCandidate({ candidateId: id, displayName: id, nameAsFiled: id, raceId, updatedAt, partyAffiliation: null, sourceUrl: null, sourceLoadedAt: null })); return withRepo([race], candidates);
}
test("totals ingest stops before the time budget and the next run resumes", async () => {
  const repo = await financeRepo(); const seen: string[] = [];
  const fec = { async getCandidateTotals(id: string) {
    seen.push(id); return { candidate_id: id, cycle: 2026, receipts: 1, disbursements: 1, cash_on_hand_end_period: 1, debts_owed_by_committee: 0 };
  }, async getCandidateCommittees() { return []; }, async *iterateCommitteeReports() { yield []; }, async getScheduleEByCandidate() { return []; }, };
  let allow = true; const first = await runTotalsIngest({ repo, fec, cycles: [2026], shouldContinue: () => { const ok = allow; allow = false; return ok; } }); equal(first.status, "partial"); equal(first.cursorCandidateId, "S6KY00001"); const saved = await repo.getTotalsWatermark(); equal(saved?.lastStatus, "partial");
  equal(saved?.cursorCandidateId, "S6KY00001"); const second = await runTotalsIngest({ repo, fec, cycles: [2026], shouldContinue: () => true }); equal(second.status, "success"); deepEqual(seen, ["S6KY00001", "S6KY00002"]); equal((await repo.getTotalsWatermark())?.cursorCandidateId, null);
});
test("a 429 keeps the cursor and records rate_limited", async () => {
  const repo = await financeRepo(); const seen: string[] = []; const limited = new FecApiError("slow down", 429, true, 0);
  const fec = { async getCandidateTotals(id: string) {
    seen.push(id); if (id === "S6KY00002") throw limited; return { candidate_id: id, cycle: 2026, receipts: 1, disbursements: 1, cash_on_hand_end_period: 1, debts_owed_by_committee: 0 };
  }, async getCandidateCommittees() { return []; }, async *iterateCommitteeReports() { yield []; }, async getScheduleEByCandidate() { return []; }, };
  const first = await runTotalsIngest({ repo, fec, cycles: [2026] }); checkFields(first, { status: "rate_limited", httpStatus: 429, retryAfterMs: 0, cursorCandidateId: "S6KY00001" }); const mark = await repo.getTotalsWatermark(); equal(mark?.lastStatus, "rate_limited"); equal(mark?.httpStatus, 429);
  match(mark?.lastError ?? "", /HTTP 429/); const second = await runTotalsIngest({ repo, fec: { ...fec, async getCandidateTotals(id: string) { seen.push(id); return { candidate_id: id, cycle: 2026, receipts: 2, disbursements: 1, cash_on_hand_end_period: 1, debts_owed_by_committee: 0 }; } }, cycles: [2026] });
  equal(second.status, "success"); deepEqual(seen, ["S6KY00001", "S6KY00002", "S6KY00002"]);
});
cases("Schedule E requests candidate totals", ["S6KY00385", "H8KY02031"], async (id) => {
  const client = new FecClient({ apiKey: "test", fetch: async (input) => { const url = new URL(String(input)); equal(url.pathname, "/v1/schedules/schedule_e/by_candidate/"); equal(url.searchParams.get("candidate_id"), id); equal(url.searchParams.get("cycle"), "2026"); return Response.json({ results: [{ candidate_id: id }] }); }, });
  deepEqual(await client.getScheduleEByCandidate(id, 2026), [{ candidate_id: id }]);
});

describe("FEC pagination", () => {
  const API_KEY = "super-secret-key";
  test("pages Form 2 filings and pauses between calls", async () => {
    const urls: string[] = []; const sleeps: number[] = [];
    const client = new FecClient({ apiKey: API_KEY, minDelayMs: 25, sleep: async (ms) => { sleeps.push(ms); }, fetch: async (input) => {
      const url = String(input); urls.push(url); const page = new URL(url).searchParams.get("page"); const body = page === "1" ? { pagination: { page: 1, pages: 2, per_page: 1 }, results: [{ file_number: 1 }] } : { pagination: { page: 2, pages: 2, per_page: 1 }, results: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }, });
    const pages = []; for await (const page of client.iterateForm2({ perPage: 1, maxPages: 5 })) { pages.push(page); }
    equal(pages.length, 1); equal(pages[0]?.results[0]?.file_number, 1); equal(sleeps.length, 1); const first = new URL(urls[0] ?? ""); equal(first.pathname, "/v1/efile/form2/"); equal(first.searchParams.get("api_key"), API_KEY); deepEqual(first.searchParams.getAll("candidate_office"), ["H", "S", "P"]);
    equal(first.searchParams.get("sort"), "load_timestamp"); equal(urls[1]?.includes("page=2"), true);
  });
  test("sends min_load_timestamp as a calendar date", () => {
    const client = new FecClient({ apiKey: API_KEY, fetch: async () => new Response("{}") }); const url = client.buildForm2Url({ minLoadTimestamp: "2026-10-25 18:29:15", page: 1 }); equal(url.searchParams.get("min_load_timestamp"), "2026-10-25"); equal(url.search.includes("18:29:15"), false);
  });
  test("retries 429 using Retry-After and keeps the key out of errors", async () => {
    let calls = 0; const sleeps: number[] = [];
    const client = new FecClient({ apiKey: API_KEY, random: () => 0, sleep: async (ms) => { sleeps.push(ms); }, fetch: async () => { calls += 1; if (calls === 1) { return new Response("{}", { status: 429, headers: { "retry-after": "1" } }); } return new Response(JSON.stringify({ results: [] }), { status: 200 }); } });
    const body = await client.getForm2Page({ page: 1, perPage: 20 }); deepEqual(body.results, []); deepEqual(sleeps, [1000]);
  });
  test("refuses to sleep through a long rate-limit window", async () => {
    const client = new FecClient({ apiKey: API_KEY, random: () => 0, sleep: async () => { throw new Error("should not sleep"); }, fetch: async () => new Response("{}", { status: 429, headers: { "retry-after": "3600" } }) });
    await assert.rejects( () => client.getForm2Page({ page: 1 }), (error: unknown) => { assert.ok(error instanceof FecApiError); equal(error.retryable, true); equal(error.message.includes(API_KEY), false); match(error.message, /rate limit window/); return true; } );
  });
  test("paces HTTP calls to the hourly limit and stops when the window is full", async () => {
    let now = 1_000_000; const sleeps: number[] = []; const client = new FecClient({ apiKey: API_KEY, minDelayMs: 0, hourlyLimit: 2, now: () => now, sleep: async (ms) => { sleeps.push(ms); now += ms; }, fetch: async () => new Response(JSON.stringify({ results: [] }), { status: 200 }) }); await client.getForm2Page({ page: 1 });
    await client.getForm2Page({ page: 1 }); deepEqual(sleeps, [1_800_000]); await assert.rejects( () => client.getForm2Page({ page: 1 }), (error: unknown) => { assert.ok(error instanceof FecApiError); equal(error.status, 429); return true; } );
  });
  test("a non-retryable HTTP error redacts the api key", async () => {
    const client = new FecClient({ apiKey: API_KEY, fetch: async () => new Response("nope", { status: 400 }) });
    await assert.rejects( () => client.getForm2Page({ page: 1 }), (error: unknown) => { assert.ok(error instanceof Error); equal(error.message.includes(API_KEY), false); match(error.message, /HTTP 400/); match(error.message, /api_key=redacted/); return true; } );
  });
});

describe("Form 2 mapping", () => {
  const retrievedAt = "2026-10-26T05:00:00.000Z";
  const president: FecForm2Filing = { address_city: "Seattle", address_state: "WA", address_str1: "77 S Washington St", address_zip: "98104", candidate_district: "0", candidate_first_name: "Lois", candidate_id: "P80011018", candidate_last_name: "Allen", candidate_middle_name: "Willow", candidate_name: "Allen, Lois Willow", candidate_office: "P", candidate_party: "REP", committee_name: "Lois Uitdeflesch", election_state: null, election_year: "2027", file_number: 2041802, image_number: "202610259945202498", load_timestamp: "2026-10-25 18:29:15", pdf_url: "https://docquery.fec.gov/pdf/498/202610259945202498/202610259945202498.pdf", } as FecForm2Filing;
  test("maps a presidential Form 2 without storing the street address", () => {
    const mapped = mapForm2Filing(president, { retrievedAt }); equal(mapped.ok, true); if (!mapped.ok) return; equal(mapped.race.raceId, "2027-president"); equal(mapped.race.office, "president"); equal(mapped.race.state, null); equal(mapped.race.district, null); equal(mapped.race.cycle, 2027); equal(mapped.race.title, "President");
    equal(mapped.race.sourceUrl, "https://www.fec.gov/data/candidates/?election_year=2027&office=P"); equal(mapped.candidate.candidateId, "P80011018"); equal(mapped.candidate.fecCandidateId, "P80011018"); equal(mapped.candidate.displayName, "Lois Willow Allen"); equal(mapped.candidate.nameAsFiled, "Allen, Lois Willow");
    equal(mapped.candidate.partyAffiliation, "REP"); equal(mapped.candidate.sourceLoadedAt, "2026-10-25 18:29:15"); equal(mapped.candidate.sourceUrl, "https://www.fec.gov/data/candidate/P80011018/"); equal(mapped.filing.formType, "F2"); equal(mapped.filing.filingId, "2041802"); equal(mapped.filing.filedAt, null);
    equal(mapped.filing.fecLoadTimestamp, "2026-10-25 18:29:15"); equal(mapped.filing.retrievedAt, retrievedAt); equal(mapped.filing.updatedAt, retrievedAt); match(mapped.filing.sourceUrl ?? "", /^https:\/\/docquery\.fec\.gov\//); const serialized = JSON.stringify(mapped); equal(serialized.includes("Washington St"), false);
    equal(serialized.includes("98104"), false); equal(serialized.includes("endorsement"), false); equal(serialized.includes("score"), false);
  });
  test("maps a House filing onto a zero-padded district race", () => {
    const mapped = mapForm2Filing( { candidate_id: "H4CA12019", candidate_name: "DOE, JANE", candidate_office: "h", candidate_party: "dem", candidate_district: "7", election_state: "ca", election_year: 2026, file_number: "99", load_timestamp: "2026-01-02T03:04:05.123Z", image_number: "202601020000000001", pdf_url: "http://evil.example/not-fec.pdf", }, { retrievedAt }, );
    equal(mapped.ok, true); if (!mapped.ok) return; equal(mapped.race.raceId, "2026-house-CA-07"); equal(mapped.race.district, "07"); equal(mapped.race.title, "U.S. House, California District 7"); equal(mapped.candidate.displayName, "Jane Doe"); equal(mapped.candidate.nameAsFiled, "Doe, Jane");
    equal(mapped.candidate.partyAffiliation, "DEM"); equal(mapped.loadTimestamp, "2026-01-02 03:04:05"); equal(mapped.filing.sourceUrl, "https://docquery.fec.gov/cgi-bin/fecimg/?202601020000000001"); match(mapped.race.sourceUrl ?? "", /office=H/); match(mapped.race.sourceUrl ?? "", /district=07/);
  });
  test("maps Senate and at-large House contests", () => {
    const senate = mapForm2Filing( { candidate_id: "S6AK00111", candidate_last_name: "Ng", candidate_first_name: "Ada", candidate_office: "S", election_state: "AK", election_year: "2026", file_number: 10, load_timestamp: "2026-03-01 00:00:00", candidate_district: "00" }, { retrievedAt } ); equal(senate.ok, true);
    if (!senate.ok) return; equal(senate.race.raceId, "2026-senate-AK"); equal(senate.race.district, null); equal(senate.race.title, "U.S. Senate, Alaska");
    const atLarge = mapForm2Filing( { candidate_id: "H6AK00001", candidate_last_name: "Ng", candidate_first_name: "Ada", candidate_office: "H", election_state: "AK", election_year: "2026", file_number: 11, load_timestamp: "2026-03-01 00:00:00", candidate_district: "0" }, { retrievedAt } ); equal(atLarge.ok, true);
    if (!atLarge.ok) return; equal(atLarge.race.raceId, "2026-house-AK-00"); equal(atLarge.race.title, "U.S. House, Alaska at-large");
  });
  test("Wyoming House district 1 is the at-large race", () => {
    const mapped = mapForm2Filing( { candidate_id: "H6WY01181", candidate_first_name: "RICHARD", candidate_last_name: "DODSON", candidate_middle_name: "L", candidate_office: "H", candidate_party: "W", candidate_district: "1", election_state: "WY", election_year: 2026, file_number: 42, load_timestamp: "2026-03-01 00:00:00" }, { retrievedAt }, );
    equal(mapped.ok, true); if (!mapped.ok) return; equal(mapped.race.raceId, "2026-house-WY-00"); equal(mapped.race.district, "00"); equal(mapped.race.title, "U.S. House, Wyoming at-large"); equal(mapped.race.jurisdiction, "Wyoming at-large"); equal(mapped.candidate.displayName, "Richard L Dodson");
    equal(mapped.candidate.partyAffiliation, "W"); match(mapped.race.sourceUrl ?? "", /district=00/);
  });
  test("Texas district 00 is not an at-large House race", () => {
    const bogus = mapForm2Filing( { candidate_id: "H6TX00001", candidate_last_name: "Ng", candidate_first_name: "Ada", candidate_office: "H", election_state: "TX", election_year: "2026", file_number: 12, load_timestamp: "2026-03-01 00:00:00", candidate_district: "00" }, { retrievedAt } );
    deepEqual(bogus, { ok: false, reason: "invalid-district" });
    const real = mapForm2Filing( { candidate_id: "H6TX07001", candidate_last_name: "Ng", candidate_first_name: "Ada", candidate_office: "H", election_state: "TX", election_year: "2026", file_number: 13, load_timestamp: "2026-03-01 00:00:00", candidate_district: "7" }, { retrievedAt } ); equal(real.ok, true); if (!real.ok) return;
    equal(real.race.raceId, "2026-house-TX-07");
  });
  test("drops a filing whose only name is n/a and strips the token from a real name", () => {
    const placeholder = mapForm2Filing( { candidate_id: "P80000001", candidate_first_name: "N/A", candidate_last_name: "n/a", candidate_name: "N/A", candidate_office: "P", election_year: 2028, file_number: 7, load_timestamp: "2026-03-01 00:00:00" }, { retrievedAt } ); deepEqual(placeholder, { ok: false, reason: "placeholder-name" });
    const named = mapForm2Filing( { candidate_id: "P60024668", candidate_first_name: "James", candidate_middle_name: "n/a", candidate_last_name: "Athans", candidate_name: "Athans, James n/a", candidate_office: "P", election_year: 2026, file_number: 8, load_timestamp: "2026-03-01 00:00:00" }, { retrievedAt } ); equal(named.ok, true);
    if (!named.ok) return; equal(named.candidate.displayName, "James Athans"); equal(named.candidate.nameAsFiled, "Athans, James");
  });
  test("skips filings that cannot form a stable race", () => {
    deepEqual( mapForm2Filing({ file_number: 1, load_timestamp: "2026-01-01 00:00:00" }, { retrievedAt }), { ok: false, reason: "unsupported-office" } );
    deepEqual( mapForm2Filing({ file_number: 1, load_timestamp: "2026-01-01 00:00:00", candidate_office: "H", election_year: "2026" }, { retrievedAt }), { ok: false, reason: "missing-state" } ); equal(buildRaceId({ office: "president", cycle: 2028, state: "US", district: "00" }), "2028-president");
  });
});
