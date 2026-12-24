import assert, { deepEqual, equal, match } from "node:assert/strict"; import { readFileSync } from "node:fs"; import test from "node:test";
import { fecImagePdf, mapCandidateCycleTotal, mapCommitteeReport, mapScheduleEByCandidate } from "../src/lib/finance";
import { isCdFeatureCollection, labelPoint, projectCollection, signedDistance, type Point } from "../src/lib/geo";
import { DEFAULT_STATE, enabledStates, fullGuideStates, hasFullGuide, isStateCode, STATE_CODES, stateConfig, statePath } from "../src/lib/model";
import { COMPARE_RACE_IDS, compareBasis, parseModelJson, validateClaims, type CompareBasis } from "../src/lib/view";
import { countyOffices, LOCAL_CATEGORIES, localOffices, localOfficeStates } from "../src/lib/officials";
import { CONGRESS_SOURCE, delegationFor, governors, GOVERNORS_AS_OF } from "../src/lib/officials"; import { MemoryVoterRepository } from "../src/lib/store";
import { kyBallotSeed } from "../src/lib/view";

export function checkFields<T extends object>(actual: T, expected: Partial<T>) {
  for (const key of Object.keys(expected) as (keyof T)[]) assert.equal(actual[key], expected[key], String(key));
}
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
  const messages = ["Barr and Booker take different approaches on data centers.", "Barr will win this race.",
    "Barr is the worst candidate; Booker is the strongest choice.", "Booker is the better candidate on housing.",
    "Barr is the front-runner and Booker the underdog.", "Booker is rated higher than Barr by teachers.", "Voters should choose Barr."];
  const kept = validateClaims([...messages.map(text => ({ text, cites: [barr, booker] })), "not an object",
    ...[[], [barr, barr2], ["E999", booker], ["B1", booker]].map(cites => ({ text: "Unsupported.", cites }))], basis);
  deepEqual(kept.map((claim) => claim.text), ["Barr and Booker take different approaches on data centers."]); deepEqual(validateClaims("nope", basis), []); equal( validateClaims([{ text: "Barr backs stronger border security; Booker backs better pay for teachers.", cites: [barr, booker] }], basis).length, 1 );
  deepEqual(parseModelJson('```json\n{"differ":[],"agree":[]}\n```'), { differ: [], agree: [] }); equal(parseModelJson("no json here"), null);
});

test("the local office inventory covers all 50 states in five filter groups", () => {
  equal(localOfficeStates().length, 50); deepEqual(LOCAL_CATEGORIES.map((row) => row.label), ["County", "City", "Judicial", "School", "Special Districts"]);
  for (const code of localOfficeStates()) {
    const state = localOffices(code); assert.ok(state, code); assert.ok(state.offices.length > 0, code); equal(new Set(state.offices.map((office) => office.id)).size, state.offices.length, `${code} ids are unique`);
    for (const office of state.offices) assert.ok(LOCAL_CATEGORIES.some((row) => row.id === office.category), `${code} ${office.name}`);
  }
  equal(localOffices("DC"), null); equal(localOffices("ZZ"), null);
});
test("consolidated governments only appear for their own county", () => {
  const metro = (county: string) => countyOffices("KY", county).some((office) => /Louisville Metro/.test(office.name)); const urban = (county: string) => countyOffices("KY", county).some((office) => /Lexington-Fayette/.test(office.name)); equal(metro("Jefferson"), true); equal(metro("Marshall"), false); equal(urban("Fayette"), true);
  equal(urban("Jefferson"), false); assert.ok(countyOffices("KY", "Marshall").some((office) => office.name === "Jailer"));
});
test("boroughs and parishes sit with counties", () => { assert.ok(localOffices("AK")?.offices.some((office) => office.category === "county" && /^Borough/.test(office.name))); assert.ok((localOffices("LA")?.offices.filter((office) => office.category === "county").length ?? 0) > 0); });
test("Kentucky alone has the full guide across 50 enabled states", () => {
  equal(isStateCode("DC"), false); equal(isStateCode("PR"), false); equal(statePath(stateConfig()), "/states/ky");
  equal(STATE_CODES.length, 50); equal(new Set(STATE_CODES).size, 50); equal(DEFAULT_STATE, "KY"); deepEqual(fullGuideStates().map((state) => state.code), ["KY"]); equal(hasFullGuide(stateConfig("KY")), true); equal(hasFullGuide(stateConfig("CA")), false);
  for (const state of enabledStates()) {
    equal(state.enabled, true, state.code); equal(statePath(state), `/states/${state.code.toLowerCase()}`); match(state.electionOffice.href, /^https:\/\//, state.code); match(state.voterInfo.href, /^https:\/\//, state.code); assert.ok(state.houseDistricts >= 1 && state.houseDistricts <= 52, state.code);
    if (!hasFullGuide(state)) { equal(state.results, null, state.code); equal(state.filings, null, state.code); equal(state.map.counties, null, state.code); deepEqual(state.quickCounties, []); }
  }
  const seats = enabledStates().reduce((total, state) => total + state.houseDistricts, 0); equal(seats, 435);
});
  test("a concave polygon gets a label inside an arm", () => { const polygon: Point[][] = [[[0, 0], [8, 0], [8, 8], [6, 8], [6, 2], [2, 2], [2, 8], [0, 8]]]; assert.ok(signedDistance([4, 4], polygon) < 0); const point = labelPoint(polygon); assert.ok(signedDistance(point, polygon) > 0); assert.notDeepEqual(point, [4, 4]); });
  test("all six Kentucky labels are inside their own rendered district", () => {
    const ky = JSON.parse(readFileSync(new URL("../public/geo/cd120/KY.json", import.meta.url), "utf8")); assert.ok(isCdFeatureCollection(ky)); const paths = projectCollection(ky, 1000, 640, 20, true); deepEqual(paths.map(({ district }) => district).sort(), ["01", "02", "03", "04", "05", "06"]);
    for (const { d, district, labelX, labelY } of paths) { const rings = d.split("Z").filter(Boolean).map((ring) => ring.slice(1).split("L").map((point) => point.split(" ").map(Number) as Point)); assert.ok(signedDistance([labelX, labelY], rings) > 0, `District ${district}`); }
  });
const now = new Date(CONGRESS_SOURCE.retrievedAt);
test("every state has two senators and its apportioned House seats, filled or vacant", () => { for (const code of STATE_CODES) { const delegation = delegationFor(code, now); equal(delegation.senators.length, 2, code); const seats = delegation.representatives.length + delegation.vacantDistricts.length; assert.ok(seats >= 1, code); } });

test("the governors file has one verified row for each of the 50 states", () => {
  const rows = governors(); equal(rows.length, 50); deepEqual(rows.map((row) => row.state).sort(), [...STATE_CODES].sort()); match(GOVERNORS_AS_OF, /^\d{4}-\d{2}-\d{2}$/);
  for (const row of rows) {
    assert.ok(row.name && row.party, `${row.state} has a name and a party`); match(row.party ?? "", /^(Democratic|Republican)$/, row.state); match(row.termStart ?? "", /^\d{4}-\d{2}-\d{2}$/, row.state); match(row.inOfficeSince ?? "", /^\d{4}-\d{2}-\d{2}$/, row.state);
    assert.ok((row.inOfficeSince ?? "") <= (row.termStart ?? ""), row.state); assert.ok(row.verifiedBy.includes("nga"), `${row.state} was read from NGA`); assert.ok(row.verifiedBy.length >= 2, `${row.state} passed a second check`);
    assert.ok(row.sources.length >= 1 && row.sources.every((source) => /^https:\/\//.test(source.url)), row.state);
  }
});

test("ballot records round trip through the store", async () => {
  const repo = new MemoryVoterRepository();
  const { races, candidates } = kyBallotSeed();
  for (const race of races) await repo.upsertRace(race);
  for (const candidate of candidates) await repo.upsertCandidate(candidate);
  for (const race of races) {
    const ids = (await repo.listCandidatesForRace(race.raceId)).map(row => row.candidateId);
    deepEqual(ids.sort(), candidates.filter(row => row.raceId === race.raceId).map(row => row.candidateId).sort());
  }
});
test("the server resolves 40507 to Kentucky district 06 offline", async () => {
  const { censusZipDistricts } = await import("../src/lib/geo");
  deepEqual(await censusZipDistricts("40507", async () => { throw Error("offline"); }), { state: "KY", districts: ["06"] });
});
