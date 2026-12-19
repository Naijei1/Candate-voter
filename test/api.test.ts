import assert, { deepEqual, equal, match } from "node:assert/strict";
import test from "node:test";
import { amplifyServerEnvLines, mergeEnvFile, quoteEnvValue } from "../scripts/write-amplify-server-env.mjs";
import { getCandidate, getCandidateFilings, getFreshness, getRace, getRaces } from "../src/lib/api/handlers";
import { type ApiDeps, timingSafeStringEqual } from "../src/lib/api/http";
import { FORM2_SCOPE_NOTE } from "../src/lib/data/model";
import { type Candidate, type Filing, type IngestWatermark, type Race } from "../src/lib/types";
import { callRoute, memoryRepo, type MemoryVoterRepository, seededRepository } from "./harness";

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
test("amplify server env copy allowlists the API key and drops the FEC key", () => {
  deepEqual( amplifyServerEnvLines({ CANDATE_TABLE_NAME: "candate-voter", CANDATE_API_KEY: "test-key-#1", CANDATE_CYCLES: "", AWS_REGION: "us-east-1", NEXT_PUBLIC_BASE_PATH: "/voter", FEC_API_KEY: "should-not-be-written", PATH: "/usr/bin" }), ["CANDATE_TABLE_NAME=candate-voter", 'CANDATE_API_KEY="test-key-#1"', "AWS_REGION=us-east-1", "NEXT_PUBLIC_BASE_PATH=/voter"], );
  equal(quoteEnvValue("ab$cd"), '"ab\\$cd"'); assert.throws(() => amplifyServerEnvLines({ CANDATE_API_KEY: "line\nbreak" }), /single-line/);
  const merged = mergeEnvFile( 'OTHER=kept\nNEXT_PUBLIC_BASE_PATH="/stale"\nCANDATE_API_KEY="old"\nFEC_API_KEY="secret"\n', ["CANDATE_TABLE_NAME=candate-voter", 'CANDATE_API_KEY="new"', "NEXT_PUBLIC_BASE_PATH=/voter"] ); match(merged, /^OTHER=kept$/m); match(merged, /^NEXT_PUBLIC_BASE_PATH=\/voter$/m);
  equal(merged.includes("stale"), false); match(merged, /CANDATE_API_KEY="new"/); equal(merged.includes("old"), false); equal(merged.includes("FEC_API_KEY"), false); equal(merged.includes("secret"), false);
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
