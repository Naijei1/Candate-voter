import assert, { equal, deepEqual, match } from "node:assert/strict";
import test, { describe } from "node:test";
import { checkFields, makeRace as race, memoryRepo, type MemoryVoterRepository, withRepo, callRoute, seededRepository, cases, makeCandidate, makeFiling } from "./harness";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FORM2_SCOPE_NOTE, houseCoverageForRaces } from "../src/lib/data/coverage";
import { timingSafeStringEqual } from "../src/lib/api/auth";
import { type ApiDeps } from "../src/lib/api/deps";
import { getCandidate, getCandidateFilings, getFreshness, getRace, getRaces } from "../src/lib/api/handlers";
import { llmsText } from "../src/lib/api/llms";
import { openApiDocument } from "../src/lib/api/openapi-document";
import { originFromHost } from "../src/lib/api/public-origin";
import { amplifyServerEnvLines, mergeEnvFile, quoteEnvValue } from "../scripts/write-amplify-server-env.mjs";
import { type Candidate, type Filing, type IngestWatermark, type Race } from "../src/lib/types";
import { chatFixture, scripted } from "./helpers/chat";
import { CHAT_INCOMPLETE_MESSAGE, CHAT_TIMEOUT_MESSAGE } from "../src/lib/chat/browser";
import { postChat } from "../src/lib/chat/pipeline";
import { executeChatTool } from "../src/lib/chat/tools";
import { type ConverseFn } from "../src/lib/chat/types";
import { raceHasCandidates, signalRace } from "../src/lib/data/candidate-signal";
import { appendExpectedRaces } from "../src/lib/data/expected-races";
import { collapseIdenticalFilings } from "../src/lib/data/filings";
import { districtHasCandidates, raceForDistrict } from "../src/lib/geo/cd119";
import { stateScoreboard, statesWithRaces } from "../src/lib/landing";

const KEY = "test-key";
function freshnessBody(watermark: IngestWatermark | null) { return { version: 1, watermark, scope: "fec-efile-form2", filingsSoFarOnly: true, scopeNote: FORM2_SCOPE_NOTE, refreshedAt: watermark?.updatedAt ?? null }; }
const updatedAt = "2026-10-26T05:00:00.000Z";
const now = new Date("2026-10-26T12:00:00.000Z");
function deps(repo: MemoryVoterRepository, env: Record<string, string | undefined> = {}): ApiDeps { return { env: { CANDATE_API_KEY: KEY, ...env }, now, repository: () => repo }; }
test("timing-safe compare covers equal values and different lengths", () => { const cases = [["abc", "abc", true], ["abc", "abd", false], ["abc", "abcd", false], ["", "x", false]] as const; for (const [left, right, expected] of cases) equal(timingSafeStringEqual(left, right), expected); });
test("api routes return 401 without a key and do not read the repository", async () => {
  const calls = deps(memoryRepo(), { CANDATE_API_KEY: KEY }); calls.repository = () => { throw new Error("repository should not be called"); }; const fresh = await getFreshness(new Request("https://voter.example/api/v1/freshness"), calls); const list = await getRaces(new Request("https://voter.example/api/v1/races"), calls);
  const race = await getRace(new Request("https://voter.example/api/v1/races/2026-senate-CA"), "2026-senate-CA", calls); const person = await getCandidate(new Request("https://voter.example/api/v1/candidates/S0CA00123"), "S0CA00123", calls);
  const filings = await getCandidateFilings(new Request("https://voter.example/api/v1/candidates/S0CA00123/filings"), "S0CA00123", calls);
  for (const response of [fresh, list, race, person, filings]) { equal(response.status, 401); equal(response.headers.get("www-authenticate"), 'Bearer realm="candate"'); deepEqual(await response.json(), { error: "unauthorized" }); equal(response.headers.get("cache-control"), "no-store"); }
});
test("a wrong key, a non-bearer scheme, and a missing server key are 401", async () => {
  const repo = memoryRepo(); const cases: [Record<string, string>, string?][] = [ [{ authorization: "Bearer other-key" }], [{ "x-api-key": "other-key" }], [{ authorization: "Basic abc", "x-api-key": KEY }], [{ authorization: `Bearer ${KEY}`, "x-api-key": "other-key" }], [{ authorization: "Bearer test-key" }, "  "] ];
  for (const [headers, key = KEY] of cases) { const request = new Request("https://voter.example/api/v1/freshness", { headers }); equal((await getFreshness(request, deps(repo, { CANDATE_API_KEY: key }))).status, 401); }
});
test("bearer and x-api-key both authorize a freshness read", async () => {
  const repo = memoryRepo(); const watermark: IngestWatermark = { source: "fec-efile-form2", lastLoadTimestamp: "2026-10-26 04:12:03", lastRunAt: updatedAt, lastStatus: "success", lastError: null, pagesFetched: 3, filingsUpserted: 12, skipped: 1, updatedAt }; await repo.saveWatermark(watermark);
  const bearer = await getFreshness( new Request("https://voter.example/api/v1/freshness", { headers: { authorization: `bearer ${KEY}` } }), deps(repo) ); equal(bearer.status, 200); deepEqual(await bearer.json(), freshnessBody(watermark));
  const apiKey = await getFreshness(new Request("https://voter.example/api/v1/freshness", { headers: { "x-api-key": KEY } }), deps(repo)); equal(apiKey.status, 200); deepEqual(await apiKey.json(), freshnessBody(watermark)); const empty = await callRoute(getFreshness, { path: "/api/v1/freshness", token: KEY }, deps(memoryRepo()));
  equal(empty.status, 200); deepEqual(await empty.json(), freshnessBody(null));
});
test("race list filters, paginates, and keeps domain fields", async () => {
  const repo = await seededRepository(); const filtered = await callRoute(getRaces, { path: "/api/v1/races?cycle=2026&state=ca&office=Senate", token: KEY }, deps(repo)); equal(filtered.status, 200); const body = await filtered.json(); deepEqual(body.cycles, [2026]);
  deepEqual(body.races.map((item: Race) => item.raceId), ["2026-senate-CA"]); equal(body.races[0].sourceUrl, "https://www.fec.gov/data/elections/"); equal(body.races[0].updatedAt, updatedAt); equal(body.nextCursor, null); equal(body.refreshedAt, null); equal(body.coverage.refreshedAt, null);
  equal(body.coverage.scope, "fec-efile-form2"); equal(body.coverage.filingsSoFarOnly, true); deepEqual(body.coverage.house, [{ cycle: 2026, state: "CA", districtsWithFilings: 1, districtsTotal: 52 }]); const page = await callRoute(getRaces, { path: "/api/v1/races?cycle=2026&state=KY&limit=1", token: KEY }, deps(repo));
  const first = await page.json(); deepEqual(first.races.map((item: Race) => item.raceId), ["2026-house-KY-01"]); equal(first.races[0].empty, true); equal(first.races[0].district, "01"); equal(first.nextCursor, "2026-house-KY-01");
  const next = await callRoute(getRaces, { path: `/api/v1/races?cycle=2026&state=KY&limit=1&cursor=${first.nextCursor}`, token: KEY }, deps(repo) ); const second = await next.json(); deepEqual(second.races.map((item: Race) => item.raceId), ["2026-house-KY-02"]); equal(second.nextCursor, "2026-house-KY-02");
  const bad = await callRoute(getRaces, { path: "/api/v1/races?office=mayor", token: KEY }, deps(repo)); equal(bad.status, 400); deepEqual(await bad.json(), { error: "bad_request", message: "office must be president, senate, or house" });
});
test("default race years follow the public index window", async () => {
  const repo = await seededRepository(); const response = await callRoute(getRaces, { path: "/api/v1/races", token: KEY }, deps(repo)); const body = await response.json(); deepEqual(body.cycles, [2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032]); equal(body.races.length, 100); equal(body.races[0].raceId, "2026-house-AK-00");
  equal(body.races[0].district, "00"); match(body.races[0].title, /at-large/); equal(body.races[0].empty, true); equal(body.nextCursor, body.races[99].raceId); const filed = body.races.find((item: Race) => item.raceId === "2026-house-CA-07"); assert.ok(filed); equal(filed.empty, undefined);
});
test("empty house stubs stay on the state list and out of coverage", async () => {
  const repo = memoryRepo();
  const house = (district: string, empty: boolean) => race({ raceId: `2026-house-KY-${district}`, office: "house", cycle: 2026, state: "KY", district, title: `U.S. House, Kentucky District ${Number(district)}`, jurisdiction: `Kentucky District ${Number(district)}`, sourceUrl: null, updatedAt: empty ? null : updatedAt, ...(empty ? { empty: true } : {}) });
  for (const district of ["01", "02", "03"]) await repo.upsertRace(house(district, true)); for (const district of ["04", "05", "06"]) await repo.upsertRace(house(district, false)); const list = await callRoute(getRaces, { path: "/api/v1/races?cycle=2026&state=KY", token: KEY }, deps(repo)); equal(list.status, 200);
  const body = await list.json(); deepEqual( body.races.map((item: Race) => item.raceId), [ "2026-house-KY-01", "2026-house-KY-02", "2026-house-KY-03", "2026-house-KY-04", "2026-house-KY-05", "2026-house-KY-06", "2026-senate-KY" ] ); equal(body.races[6].empty, true); equal(body.races[0].empty, true);
  equal(body.races[0].updatedAt, null); equal(Object.hasOwn(body.races[0], "candidates"), false); equal(body.races[5].empty, undefined); deepEqual(body.coverage.house, [{ cycle: 2026, state: "KY", districtsWithFilings: 3, districtsTotal: 6 }]);
  const detail = await callRoute(getRace, { path: "/api/v1/races/2026-house-KY-01", token: KEY }, "2026-house-KY-01", deps(repo)); equal(detail.status, 200); const detailBody = await detail.json(); equal(detailBody.race.empty, true); equal(detailBody.race.updatedAt, null); deepEqual(detailBody.candidates, []);
  equal(detailBody.coverage.house[0].districtsWithFilings, 3); equal(detailBody.coverage.house[0].districtsTotal, 6);
});
test("race, candidate, and filing routes return stored shapes", async () => {
  const repo = await seededRepository(); const raceResponse = await callRoute(getRace, { path: "/api/v1/races/2026-senate-CA", token: KEY }, "2026-senate-CA", deps(repo)); equal(raceResponse.status, 200); const raceBody = await raceResponse.json(); equal(raceBody.race.raceId, "2026-senate-CA");
  deepEqual(raceBody.candidates.map((item: Candidate) => item.displayName), ["Ada Klein", "Zoe Nguyen"]); deepEqual(raceBody.candidates.map((item: Candidate) => item.partyAffiliation), ["REP", "DEM"]);
  deepEqual( raceBody.candidates.map((item: { partyCode: string; partyLabel: string }) => [item.partyCode, item.partyLabel]), [["REP", "Republican"], ["DEM", "Democratic"]] ); equal(raceBody.coverage.filingsSoFarOnly, true); equal(raceBody.refreshedAt, null); equal(raceBody.coverage.refreshedAt, null);
  equal(raceBody.candidates[0].multiFilingNote, null); deepEqual(raceBody.candidates[0].alternateFilings, []); const missingRace = await callRoute(getRace, { path: "/api/v1/races/2026-senate-NY", token: KEY }, "2026-senate-NY", deps(repo)); equal(missingRace.status, 404);
  const senateStub = await callRoute(getRace, { path: "/api/v1/races/2026-senate-WY", token: KEY }, "2026-senate-WY", deps(repo)); equal(senateStub.status, 200); const senateBody = await senateStub.json(); equal(senateBody.race.raceId, "2026-senate-WY"); equal(senateBody.race.empty, true); deepEqual(senateBody.candidates, []);
  const houseStub = await callRoute(getRace, { path: "/api/v1/races/2026-house-WY-00", token: KEY }, "2026-house-WY-00", deps(repo)); equal(houseStub.status, 200); const houseBody = await houseStub.json(); equal(houseBody.race.district, "00"); match(houseBody.race.title, /at-large/); deepEqual(houseBody.candidates, []);
  const candidateResponse = await callRoute(getCandidate, { path: "/api/v1/candidates/S0CA00123", token: KEY }, "S0CA00123", deps(repo)); const candidateBody = await candidateResponse.json(); equal(candidateBody.candidate.displayName, "Ada Klein"); equal(candidateBody.candidate.partyAffiliation, "REP");
  equal(candidateBody.race.raceId, "2026-senate-CA"); const filingsResponse = await callRoute(getCandidateFilings, { path: "/api/v1/candidates/S0CA00123/filings", token: KEY }, "S0CA00123", deps(repo) ); const filingsBody = await filingsResponse.json(); deepEqual(filingsBody.filings.map((item: Filing) => item.filingId), ["200", "100"]);
  equal(filingsBody.filings[0].formType, "F2"); equal(filingsBody.filings[0].fecLoadTimestamp, "2026-10-20 00:00:00"); equal(filingsBody.filings[0].sourceUrl.startsWith("https://"), true); const missingFilings = await callRoute(getCandidateFilings, { path: "/api/v1/candidates/S0CA00000/filings", token: KEY }, "S0CA00000", deps(repo) );
  equal(missingFilings.status, 404); const badId = await callRoute(getCandidate, { path: "/api/v1/candidates/not%20an%20id", token: KEY }, "not an id", deps(repo)); equal(badId.status, 404);
});
test("a table failure returns 503", async () => { const response = await callRoute(getFreshness, { path: "/api/v1/freshness", token: KEY }, { env: { CANDATE_API_KEY: KEY }, repository: () => { throw new Error("dynamo down"); } }); equal(response.status, 503); deepEqual(await response.json(), { error: "unavailable" }); });
test("route modules require a key before touching the table", async () => {
  const previous = process.env.CANDATE_API_KEY; delete process.env.CANDATE_API_KEY;
  try {
    const routes = ["../src/app/api/v1/freshness/route.ts", "../src/app/api/v1/races/route.ts", "../src/app/api/v1/lookup/zip/route.ts"];
    for (const path of routes) { const routeModule = await import(path); const response = await routeModule.GET(new Request("https://voter.example/api/v1/freshness")); equal(response.status, 401); equal(routeModule.runtime, "nodejs"); }
    const raceRoute = await import("../src/app/api/v1/races/[raceId]/route"); const raceResponse = await raceRoute.GET( new Request("https://voter.example/api/v1/races/2026-senate-CA"), { params: Promise.resolve({ raceId: "2026-senate-CA" }) } ); equal(raceResponse.status, 401);
    const candidateRoute = await import("../src/app/api/v1/candidates/[candidateId]/route"); const candidateResponse = await candidateRoute.GET( new Request("https://voter.example/api/v1/candidates/S0CA00123"), { params: Promise.resolve({ candidateId: "S0CA00123" }) } ); equal(candidateResponse.status, 401);
    const filingsRoute = await import("../src/app/api/v1/candidates/[candidateId]/filings/route"); const filingsResponse = await filingsRoute.GET( new Request("https://voter.example/api/v1/candidates/S0CA00123/filings"), { params: Promise.resolve({ candidateId: "S0CA00123" }) } ); equal(filingsResponse.status, 401);
  } finally {
    if (previous == null) delete process.env.CANDATE_API_KEY; else process.env.CANDATE_API_KEY = previous;
  }
});
test("race index, state filter, and race detail share top-level refreshedAt", async () => {
  const repo = await seededRepository(); const watermark: IngestWatermark = { source: "fec-efile-form2", lastLoadTimestamp: "2026-10-26 04:12:03", lastRunAt: updatedAt, lastStatus: "success", lastError: null, pagesFetched: 1, filingsUpserted: 2, skipped: 0, updatedAt }; await repo.saveWatermark(watermark);
  const index = await callRoute(getRaces, { path: "/api/v1/races?cycle=2026", token: KEY }, deps(repo)); const indexBody = await index.json(); equal(indexBody.refreshedAt, updatedAt); equal(indexBody.coverage.refreshedAt, updatedAt);
  const state = await callRoute(getRaces, { path: "/api/v1/races?cycle=2026&state=CA", token: KEY }, deps(repo)); const stateBody = await state.json(); equal(stateBody.refreshedAt, updatedAt); equal(stateBody.coverage.refreshedAt, updatedAt); equal(stateBody.races.filter((item: Race) => item.office === "house").length, 52);
  equal(stateBody.races.find((item: Race) => item.raceId === "2026-house-CA-07")?.empty, undefined); equal(stateBody.races.find((item: Race) => item.raceId === "2026-house-CA-01")?.empty, true); equal(stateBody.races.filter((item: Race) => item.office === "senate").map((item: Race) => item.raceId).join(), "2026-senate-CA");
  equal(stateBody.coverage.house[0].districtsWithFilings, 1); equal(stateBody.coverage.house[0].districtsTotal, 52); const raceResponse = await callRoute(getRace, { path: "/api/v1/races/2026-senate-CA", token: KEY }, "2026-senate-CA", deps(repo)); const raceBody = await raceResponse.json(); equal(raceBody.refreshedAt, updatedAt);
  equal(raceBody.coverage.refreshedAt, updatedAt);
});
test("openapi and llms.txt describe the public read surface", () => {
  const spec = openApiDocument("https://voter.example"); match(spec, /servers:\n {2}- url: https:\/\/voter\.example/);
  for (const path of [ "/api/v1/races:", "/api/v1/races/{raceId}:", "/api/v1/candidates/{candidateId}:", "/api/v1/candidates/{candidateId}/filings:", "/api/v1/freshness:", "/api/v1/lookup/zip:", "/api/v1/me/follows:", "/api/v1/me/preferences:", "/api/chat:" ]) { equal(spec.includes(path), true, path); }
  for (const pattern of [ /YOUR_API_KEY/, /page-level data-refreshed/, /empty: true/, /Frontend map join/, /2026-house-KY-01/, /2026-house-WY-00/, /does not expose district geometry/ ]) match(spec, pattern); equal(spec.includes("/api/v1/geo:"), false); match(spec, /Default 100/);
  match(spec, /required: \[version, cycles, races, nextCursor, refreshedAt\]/); match(spec, /required: \[version, race, candidates, refreshedAt\]/); equal(spec.includes("FEC_API_KEY"), false); equal(spec.includes("__SERVER_URL__"), false); const text = llmsText({ origin: "https://voter.example", basePath: "" });
  for (const pattern of [ /https:\/\/voter\.example\/sources/, /https:\/\/voter\.example\/openapi\.yaml/, /https:\/\/voter\.example\/api\/v1\/freshness/, /YOUR_API_KEY/, /House district map join/, /2026-house-KY-01/, /2026-house-WY-00/, /does not expose district geometry/ ]) match(text, pattern);
});
test("public origin falls back when the host header is unusable", () => {
  equal(originFromHost({ host: "voter.example:443", proto: "https" }), "https://voter.example:443"); equal(originFromHost({ host: "localhost:3000", proto: null }), "http://localhost:3000"); equal(originFromHost({ host: "evil host", proto: "https" }), "https://voter.naijei.com");
});
test("amplify server env copy allowlists the API key and drops the FEC key", () => {
  deepEqual( amplifyServerEnvLines({ CANDATE_TABLE_NAME: "candate-voter", CANDATE_API_KEY: "test-key-#1", CANDATE_CYCLES: "", AWS_REGION: "us-east-1", NEXT_PUBLIC_BASE_PATH: "/voter", FEC_API_KEY: "should-not-be-written", PATH: "/usr/bin" }), ["CANDATE_TABLE_NAME=candate-voter", 'CANDATE_API_KEY="test-key-#1"', "AWS_REGION=us-east-1", "NEXT_PUBLIC_BASE_PATH=/voter"], );
  equal(quoteEnvValue("ab$cd"), '"ab\\$cd"'); assert.throws(() => amplifyServerEnvLines({ CANDATE_API_KEY: "line\nbreak" }), /single-line/);
  const merged = mergeEnvFile( 'OTHER=kept\nNEXT_PUBLIC_BASE_PATH="/stale"\nCANDATE_API_KEY="old"\nFEC_API_KEY="secret"\n', ["CANDATE_TABLE_NAME=candate-voter", 'CANDATE_API_KEY="new"', "NEXT_PUBLIC_BASE_PATH=/voter"] ); match(merged, /^OTHER=kept$/m); match(merged, /^NEXT_PUBLIC_BASE_PATH=\/voter$/m);
  equal(merged.includes("stale"), false); match(merged, /CANDATE_API_KEY="new"/); equal(merged.includes("old"), false); equal(merged.includes("FEC_API_KEY"), false); equal(merged.includes("secret"), false);
});
test("the amplify env script writes .env.production without copying FEC_API_KEY", () => {
  const dir = mkdtempSync(join(tmpdir(), "candate-env-")); writeFileSync(join(dir, ".env.production"), 'NEXT_PUBLIC_BASE_PATH="/stale"\nFEC_API_KEY="keep"\n');
  const result = spawnSync( process.execPath, [join(process.cwd(), "scripts/write-amplify-server-env.mjs")], { cwd: dir, env: { ...process.env, CANDATE_TABLE_NAME: "candate-voter", CANDATE_API_KEY: "local-test-key", AWS_REGION: "us-east-1", NEXT_PUBLIC_BASE_PATH: "/voter", FEC_API_KEY: "should-not-be-written" }, encoding: "utf8" }, );
  equal(result.status, 0, result.stderr); const text = readFileSync(join(dir, ".env.production"), "utf8"); match(text, /^CANDATE_TABLE_NAME=candate-voter$/m); match(text, /^CANDATE_API_KEY=local-test-key$/m); match(text, /^AWS_REGION=us-east-1$/m); match(text, /^NEXT_PUBLIC_BASE_PATH=\/voter$/m); equal(text.includes("stale"), false);
  equal(text.includes("FEC_API_KEY"), false); equal(text.includes("should-not-be-written"), false); equal(text.includes("keep"), false); equal(/^PATH=/m.test(text), false);
});
test("Texas does not expose a stored at-large House race", async () => {
  const repo = await withRepo([ race({ raceId: "2026-house-TX-00", office: "house", cycle: 2026, state: "TX", district: "00", title: "U.S. House, Texas at-large", jurisdiction: "Texas at-large" }), race({ raceId: "2026-house-TX-07", office: "house", cycle: 2026, state: "TX", district: "07", title: "U.S. House, Texas District 7", jurisdiction: "Texas District 7" }) ]);
  const list = await callRoute(getRaces, { path: "/api/v1/races?cycle=2026&state=TX&office=house&limit=100", token: KEY }, deps(repo)); equal(list.status, 200); const body = await list.json(); const ids = body.races.map((item: Race) => item.raceId); equal(ids.includes("2026-house-TX-00"), false);
  equal(ids.includes("2026-house-TX-07"), true); equal(ids.filter((id: string) => id.startsWith("2026-house-TX-")).length, 38); const detail = await callRoute(getRace, { path: "/api/v1/races/2026-house-TX-00", token: KEY }, "2026-house-TX-00", deps(repo)); equal(detail.status, 404);
  deepEqual(await detail.json(), { error: "not_found" });
});
test("OpenAPI document stays on OpenAPI 3.0.3 without 3.1-only null syntax", () => { const doc = openApiDocument("https://voter.naijei.com"); match(doc, /^openapi: 3\.0\.3$/m); assert.doesNotMatch(doc, /type:\s*\n\s*-\s*null/m); assert.doesNotMatch(doc, /type:\s*null\b/m); match(doc, /nullable: true/); });

describe("Public data contracts", () => {
  const KEY = "test-key"; const updatedAt = "2026-10-26T05:00:00.000Z"; const now = new Date("2026-10-26T12:00:00.000Z"); const ROOT = "https://voter.example";
  function candidate( partial: Pick<Candidate, "candidateId" | "displayName" | "raceId" | "office"> & Partial<Candidate>, ): Candidate { return makeCandidate({ nameAsFiled: partial.displayName, sourceUrl: `https://www.fec.gov/data/candidate/${partial.candidateId}/`, sourceLoadedAt: "2026-10-01 00:00:00", updatedAt, ...partial }); }
  function filing(partial: Pick<Filing, "filingId" | "fecLoadTimestamp"> & Partial<Filing>): Filing { return makeFiling({ candidateId: "H6TX00001", raceId: "2026-senate-TX", filedAt: "2026-03-01", sourceUrl: "https://docquery.fec.gov/cgi-bin/forms/H6TX00001/1/", updatedAt, ...partial }); }
  const chatDeps = chatFixture(now, ROOT, { CANDATE_CHAT_ENABLED: "true" }); function post(body: unknown): Request { return new Request("https://voter.example/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.44" }, body: JSON.stringify(body) }); }
  test("Idaho empty stubs are not a has-candidates signal", () => {
    const stubs = appendExpectedRaces([], [2026], { state: "ID" }).map(signalRace); equal(stubs.length > 0, true); equal(stubs.every((item) => item.empty === true && item.hasCandidates === false), true); equal(statesWithRaces(stubs).includes("ID"), false);
    for (const district of ["01", "02"]) { equal(districtHasCandidates(raceForDistrict(stubs, "ID", district)), false); }
    const board = stateScoreboard(stubs, "ID", 2026); equal(board.senateFilings, 0); equal(board.districtsWithFilings, 0); const coverage = houseCoverageForRaces(stubs, [2026], "ID"); equal(coverage[0]?.districtsWithFilings, 0); equal(coverage[0]?.districtsTotal, 2);
    const joined = race({ raceId: "2026-house-ID-01", office: "house", cycle: 2026, state: "ID", district: "01", title: "U.S. House, Idaho District 1", hasCandidates: false }); const withEmptyList = { ...joined, empty: undefined, candidates: [] as unknown[] }; equal(raceHasCandidates(withEmptyList), false);
    equal(statesWithRaces([withEmptyList]).includes("ID"), false); equal(districtHasCandidates(withEmptyList), false);
  });
  test("Solomon write-ins stay visible across Senate and House with filing metadata", async () => {
    const repo = await withRepo([ race({ raceId: "2026-senate-TX", office: "senate", cycle: 2026, state: "TX", title: "U.S. Senate, Texas", jurisdiction: "Texas" }), race({ raceId: "2026-house-TX-01", office: "house", cycle: 2026, state: "TX", district: "01", title: "U.S. House, Texas District 1", jurisdiction: "Texas District 1" }) ], [ candidate({ candidateId: "S6TX00644", displayName: "Gavin Solomon", raceId: "2026-senate-TX", office: "senate", partyAffiliation: "WRI" }), candidate({ candidateId: "S6TX00693", displayName: "Gavin Solomon", raceId: "2026-house-TX-01", office: "house", partyAffiliation: "W" }) ]);
    const senate = await callRoute(getRace, { path: "/api/v1/races/2026-senate-TX", token: KEY }, "2026-senate-TX", deps(repo)); const senateBody = await senate.json(); equal(senateBody.candidates.length, 1); const senateRow = senateBody.candidates[0];
    checkFields(senateRow, { candidateId: "S6TX00644", writeIn: true, multiFiling: true }); const fecIds = senateRow.filings.map((item: { fecId: string }) => item.fecId).sort(); deepEqual(fecIds, ["S6TX00644", "S6TX00693"]); const raceIds = senateRow.filings.map((item: { raceId: string }) => item.raceId).sort();
    deepEqual(raceIds, ["2026-house-TX-01", "2026-senate-TX"]); const houseFiling = senateRow.filings.find((item: { raceId: string }) => item.raceId === "2026-house-TX-01"); checkFields(houseFiling, { office: "house", district: "01", writeIn: true });
    const house = await callRoute(getRace, { path: "/api/v1/races/2026-house-TX-01", token: KEY }, "2026-house-TX-01", deps(repo)); const houseBody = await house.json(); equal(houseBody.candidates.length, 1); equal(houseBody.candidates[0].candidateId, "S6TX00693"); equal(houseBody.candidates[0].multiFiling, true);
    equal(houseBody.candidates[0].writeIn, true); const direct = await callRoute(getCandidate, { path: "/api/v1/candidates/S6TX00644", token: KEY }, "S6TX00644", deps(repo)); const directBody = await direct.json(); deepEqual(directBody.candidate.alternateFilings, []); equal(directBody.candidate.filings.length, 2);
    equal(directBody.candidate.multiFiling, true);
  });
  test("identical Form 2 rows collapse and distinct timestamps stay", async () => {
    const sameImage = collapseIdenticalFilings([ filing({ filingId: "old", fecLoadTimestamp: "2026-01-01 00:00:00", imageNumber: "IMG9" }), filing({ filingId: "new", fecLoadTimestamp: "2026-06-01 00:00:00", imageNumber: "IMG9" }) ]); deepEqual(sameImage.map((item) => item.filingId), ["new"]);
    const distinctTimes = collapseIdenticalFilings([ filing({ filingId: "100", fecLoadTimestamp: "2026-01-01 00:00:00", sourceUrl: "https://docquery.fec.gov/cgi-bin/forms/H6TX00001/100/" }), filing({ filingId: "200", fecLoadTimestamp: "2026-06-01 00:00:00", sourceUrl: "https://docquery.fec.gov/cgi-bin/forms/H6TX00001/100/" }) ]);
    deepEqual(distinctTimes.map((item) => item.filingId), ["200", "100"]); const repo = await withRepo([], [ candidate({ candidateId: "H6TX00001", displayName: "James Talarico", raceId: "2026-senate-TX", office: "senate" }) ]);
    await repo.upsertFiling(filing({ filingId: "1", fecLoadTimestamp: "2026-01-01 00:00:00", imageNumber: "IMG1" })); await repo.upsertFiling(filing({ filingId: "2", fecLoadTimestamp: "2026-02-01 00:00:00", imageNumber: "IMG1" }));
    await repo.upsertFiling(filing({ filingId: "3", fecLoadTimestamp: "2026-03-01 00:00:00", imageNumber: "IMG2" })); const response = await callRoute(getCandidateFilings, { path: "/api/v1/candidates/H6TX00001/filings", token: KEY }, "H6TX00001", deps(repo)); const body = await response.json();
    deepEqual(body.filings.map((item: Filing) => item.filingId), ["3", "2"]);
  });
  test("year selects the race list and a mismatched race id is omitted", async () => {
    const repo = await withRepo([ race({ raceId: "2024-senate-KY", office: "senate", cycle: 2024, state: "KY", title: "U.S. Senate, Kentucky", jurisdiction: "Kentucky" }), race({ raceId: "2026-senate-KY", office: "senate", cycle: 2026, state: "KY", title: "U.S. Senate, Kentucky", jurisdiction: "Kentucky" }), race({ raceId: "2024-house-ID-01", office: "house", cycle: 2026, state: "ID", district: "01", title: "wrong year id", jurisdiction: "Idaho District 1" }) ]);
    const y2024 = await callRoute(getRaces, { path: "/api/v1/races", token: KEY, query: { year: "2024", state: "KY", office: "senate" } }, deps(repo)); const body2024 = await y2024.json(); deepEqual(body2024.cycles, [2024]); deepEqual(body2024.races.map((item: Race) => item.raceId), ["2024-senate-KY"]);
    const y2026 = await callRoute(getRaces, { path: "/api/v1/races", token: KEY, query: { year: "2026", state: "KY", office: "senate" } }, deps(repo)); const body2026 = await y2026.json(); deepEqual(body2026.races.map((item: Race) => item.raceId), ["2026-senate-KY"]); equal(body2026.races[0].hasCandidates, true);
    const mismatch = await callRoute(getRaces, { path: "/api/v1/races?year=2026&cycle=2024", token: KEY }, deps(repo)); equal(mismatch.status, 400); equal((await mismatch.json()).message, "year and cycle must match");
    const idaho = await callRoute(getRaces, { path: "/api/v1/races?year=2026&state=ID&office=house", token: KEY }, deps(repo)); const idahoBody = await idaho.json(); equal(idahoBody.races.some((item: Race) => item.raceId === "2024-house-ID-01"), false);
    equal(idahoBody.races.every((item: Race) => item.raceId.startsWith("2026-")), true); const tool = await executeChatTool("list_races", { state: "KY", office: "senate" }, { repo, env: {}, now, root: ROOT, cycle: 2024 }); equal(tool.ok, true); if (!tool.ok) return; const listed = tool.content.races as Array<{ raceId: string }>;
    deepEqual(tool.content.cycles, [2024]); deepEqual(listed.map((item) => item.raceId), ["2024-senate-KY"]); const explicit = await executeChatTool( "list_races", { state: "KY", office: "senate", year: 2026 }, { repo, env: {}, now, root: ROOT, cycle: 2024 } ); equal(explicit.ok, true); if (!explicit.ok) return;
    deepEqual(explicit.content.cycles, [2024]); const explicitRaces = explicit.content.races as Array<{ raceId: string }>; equal(explicitRaces.some((item) => item.raceId === "2024-senate-KY"), true); equal(explicitRaces.some((item) => item.raceId.startsWith("2026-")), false);
  });
  cases("Ask accepts the year alias for", [ "What is the difference between a primary and a general election?", "What is a write-in candidate?", "What is a Form 2 filing?" ], async (message) => {
    const model = scripted([ { stopReason: "end_turn", message: { role: "assistant", content: [{ text: JSON.stringify({ answer_markdown: "A **primary** picks each party's nominee.", sources: [], refused: false, mode: "factual" }) }] } } ]);
    const response = await postChat(post({ message, year: 2026, state: "KY" }), chatDeps(memoryRepo(), model)); equal(response.status, 200, message); equal((await response.json()).refused, false, message); equal(model.calls, 1, message);
  });
  test("Ask rejects year mismatches and reports model failures", async () => {
    const quiet = scripted([]); const mismatch = await postChat(post({ message: "Who filed?", year: 2026, cycle: 2024 }), chatDeps(memoryRepo(), quiet)); equal(mismatch.status, 400); equal((await mismatch.json()).message, "year and cycle must match");
    const raceYear = await postChat( post({ message: "Who filed in this race?", raceId: "2026-senate-KY", year: 2024 }), chatDeps(memoryRepo(), quiet) ); equal(raceYear.status, 400); equal((await raceYear.json()).message, "raceId year must match year");
    const hung = (async () => { await new Promise((resolve) => setTimeout(resolve, 80)); return { stopReason: "end_turn", message: { role: "assistant" as const, content: [{ text: "late" }] } }; }) as ConverseFn;
    const timed = await postChat( post({ message: "Summarize the California Senate race." }), chatDeps(memoryRepo(), hung, { budgetMs: 30 }) ); equal(timed.status, 503); const timedBody = await timed.json(); equal(timedBody.error, "unavailable"); equal(timedBody.code, "timeout"); equal(timedBody.message, CHAT_TIMEOUT_MESSAGE);
    const incomplete = await postChat( post({ message: "Summarize the California Senate race." }), chatDeps( memoryRepo(), async () => ({ stopReason: "max_tokens", message: { role: "assistant", content: [{ text: "partial" }] } }) ) ); equal(incomplete.status, 503); const incompleteBody = await incomplete.json();
    equal(incompleteBody.error, "unavailable"); equal(incompleteBody.code, "incomplete"); equal(incompleteBody.message, CHAT_INCOMPLETE_MESSAGE); const spec = openApiDocument("https://voter.example"); for (const pattern of [/timeout/, /model_unavailable/, /hasCandidates/, /multiFiling/]) match(spec, pattern);
  });
});

const endpoints = {
  GET: ["health", "compare", "auth/session", "v1/races", "v1/races/[raceId]", "v1/lookup/zip", "v1/candidates/[candidateId]", "v1/candidates/[candidateId]/filings", "v1/freshness"],
  POST: ["alerts/dispatch", "admin/checks", "admin/corrections", "auth/sign-up", "auth/sign-out", "auth/sign-in", "chat", "corrections"],
  PUT: ["alerts/email", "admin/copy"], "GET PUT": ["v1/me/preferences", "news/feed"], "DELETE GET PUT": ["v1/me/follows"], "POST PUT": ["admin/media"], "DELETE GET POST": ["follows"]
};
for (const [methods, paths] of Object.entries(endpoints)) for (const path of paths) test(`/api/${path} supports ${methods}`, async () => {
  const handlers = await import(`../src/app/api/${path}/route.ts`);
  deepEqual(Object.keys(handlers).filter(key => /^[A-Z]+$/.test(key) && typeof handlers[key] === "function").sort(), methods.split(" "));
});
