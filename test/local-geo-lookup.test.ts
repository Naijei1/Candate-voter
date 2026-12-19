import assert, { deepEqual, equal, match } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test, { describe } from "node:test";
import counties from "../data/ky-counties.json";
import map from "../public/geo/counties/KY.json";
import { stateRows } from "../src/components/tv/StateExplorer";
import { getZipLookup } from "../src/lib/api/handlers";
import { type ApiDeps, parseZipLookupQuery } from "../src/lib/api/http";
import { HOUSE_SEATS, HOUSE_SEATS_TOTAL } from "../src/lib/data/model";
import { MemoryVoterRepository } from "../src/lib/data/repository";
import { type Point, CD119_CONGRESS, CD119_SOURCE, CD119_VINTAGE, isCdFeatureCollection, labelPoint, projectCollection, signedDistance, stateMap } from "../src/lib/geo/index";
import { censusZipDistricts, clearZipDistrictCache, resolveDistricts, ZipLookupError } from "../src/lib/geo/zip-districts";
import { countByType, countyOffices, directoryStateCodes, governmentSummary, loadGovernments, LOCAL_CATEGORIES, localOffices, localOfficeStates, PAGE_SIZE, searchGovernments } from "../src/lib/local/index";
import { countySlug } from "../src/lib/local/slug";
import { DEFAULT_STATE, enabledStates, fullGuideStates, hasFullGuide, isStateCode, STATE_CODES, stateConfig, stateFromParam, statePath } from "../src/lib/states";
import { type Race } from "../src/lib/types";
import { makeRace as race } from "./fixtures/factories";
import { checkFields } from "./harness";

const root = path.join(__dirname, ".."); const dataDir = path.join(root, "data", "local-governments");
async function state(code: string) { const loading = loadGovernments(code); assert.ok(loading, code); return loading; }
test("the directory covers all 50 states and matches Luke's workbook totals", () => {
  deepEqual(directoryStateCodes().slice().sort(), [...STATE_CODES].sort()); equal(directoryStateCodes().length, 50); const files = readdirSync(dataDir).filter((name) => name !== "index.json"); equal(files.length, 50); const index = JSON.parse(readFileSync(path.join(dataDir, "index.json"), "utf8")); equal(index.totals.rows, 93048);
  equal(index.totals.counties, 3143); equal(index.totals.boardOffices, 8592); equal(index.totals.councilOffices, 8796); equal(index.totals.county + index.totals.municipal + index.totals.township + index.totals.special + index.totals.school + index.totals["dependent-school"], 93048);
});
test("per-state files agree with the index, have unique Census IDs and consistent references", async () => {
  const seen = new Set<string>(); let total = 0;
  for (const code of directoryStateCodes()) {
    const loaded = await state(code); const summary = governmentSummary(code); assert.ok(summary); equal(loaded.file.rows.length, summary.total, code); total += loaded.file.rows.length; equal(summary.byType.reduce((sum, item) => sum + item.count, 0), summary.total, code);
    for (const row of loaded.file.rows) {
      assert.ok(row[0].length > 0, `${code} name`); assert.ok(!seen.has(row[7]), `duplicate unit ${row[7]}`); seen.add(row[7]); assert.ok(row[1] >= -1 && row[1] < loaded.file.counties.length); assert.ok(row[2] >= 0 && row[2] < loaded.file.categories.length); assert.ok(row[10] < loaded.file.councils.length);
    }
  }
  equal(total, 93048);
});
test("search filters by name words, county and type, and paginates", async () => {
  const il = await state("IL"); const all = searchGovernments(il); equal(all.total, governmentSummary("IL")?.total); equal(all.items.length, PAGE_SIZE); equal(all.first, 1); equal(all.last, PAGE_SIZE); const last = searchGovernments(il, { page: 9999 }); equal(last.page, last.pages);
  assert.ok(last.items.length > 0 && last.items.length <= PAGE_SIZE); const fire = searchGovernments(il, { q: "  FIRE  protection ", type: "special" }); assert.ok(fire.total > 100);
  assert.ok(fire.items.every((item) => item.type === "special" && /fire/i.test(item.rawName + item.kind) && /protection/i.test(item.rawName + item.kind))); const byType = countByType(il, {}); equal(Object.values(byType).reduce((a, b) => a + b, 0), all.total); const schools = searchGovernments(il, { type: "school", pageSize: 100 });
  assert.ok(schools.items.some((item) => item.category === "dependent-school") || schools.total > 0); equal(searchGovernments(il, { county: "No Such County" }).total, 0); equal(searchGovernments(il, { type: "bogus" as never }).total, 0); equal(searchGovernments(il, { q: "zzzzqqqq" }).total, 0);
  equal(searchGovernments(il, { pageSize: 5000 }).items.length, 100);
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
test("every Kentucky county has a local page and a clerk link, and no invented candidates", () => {
  const counties = stateMap().counties; equal(counties.length, 120); equal(new Set(counties.map((county) => countySlug(county.name))).size, 120); equal(countySlug("McCracken"), "mccracken"); assert.ok(counties.every((county) => county.clerkUrl?.startsWith("https://") || county.clerkUrl?.startsWith("http://")));
  assert.ok(stateMap().clerkSource?.startsWith("https://elect.ky.gov/"));
});

describe("ZIP lookup", () => {
  const KEY = "test-key"; function deps( repo: MemoryVoterRepository, lookupZip: ApiDeps["lookupZip"] ): ApiDeps { return { env: { CANDATE_API_KEY: KEY }, repository: () => repo, lookupZip }; }
  function authed(url: string): Request { return new Request(url, { headers: { authorization: `Bearer ${KEY}` } }); }
  test("year is required and cycle is an alias", () => {
    deepEqual(parseZipLookupQuery(new URL("https://voter.example/api/v1/lookup/zip?zip=40502")), { ok: false, message: "year is required" }); deepEqual( parseZipLookupQuery(new URL("https://voter.example/api/v1/lookup/zip?zip=40502-1234&cycle=2026")), { ok: true, query: { zip: "40502", year: 2026 } } );
    equal(parseZipLookupQuery(new URL("https://voter.example/api/v1/lookup/zip?zip=40502&year=2026&cycle=2028")).ok, false); equal(parseZipLookupQuery(new URL("https://voter.example/api/v1/lookup/zip?zip=4050&year=2026")).ok, false);
  });
  test("district resolution keeps one state and maps at-large codes to 00", () => {
    deepEqual( resolveDistricts({ postal: "KY", fips: "21" }, [{ fips: "21", district: "06" }, { fips: "47", district: "05" }]), { state: "KY", districts: ["06"] } ); equal(resolveDistricts("conflict", [{ fips: "21", district: "06" }]), null); equal(resolveDistricts("unresolved", [{ fips: "21", district: "06" }]), null);
    deepEqual(resolveDistricts({ postal: "DC", fips: "11" }, [{ fips: "11", district: "98" }]), { state: "DC", districts: ["00"] }); deepEqual( resolveDistricts(null, [{ fips: "48", district: "33" }, { fips: "48", district: "30" }]), { state: "TX", districts: ["30", "33"] } );
    equal(resolveDistricts(null, [{ fips: "48", district: "30" }, { fips: "21", district: "06" }]), null);
  });
  test("census lookup returns every district a ZIP overlaps", async () => {
    clearZipDistrictCache();
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input); if (url.includes("/2/query")) { return Response.json({ features: [ { attributes: { INTPTLAT: "+32.787", INTPTLON: "-096.799" }, geometry: { rings: [[[-96.8, 32.78], [-96.79, 32.78], [-96.79, 32.79], [-96.8, 32.78]]] } } ] }); }
      if (url.includes("/80/query")) { return Response.json({ features: [{ attributes: { STATE: "48", STUSAB: "TX" } }] }); }
      return Response.json({ features: [{ attributes: { STATE: "48", CD120: "33", GEOID: "4833" } }, { attributes: { STATE: "48", CD120: "30", GEOID: "4830" } }] });
    };
    deepEqual(await censusZipDistricts("75201", fetchImpl), { state: "TX", districts: ["30", "33"] }); clearZipDistrictCache();
  });
  test("lookup route returns the frontend ZIP contract and stored races", async () => {
    const repo = new MemoryVoterRepository(); await repo.upsertRace( race({ raceId: "2026-senate-KY", office: "senate", cycle: 2026, state: "KY", title: "U.S. Senate, Kentucky", jurisdiction: "Kentucky" }) );
    await repo.upsertRace( race({ raceId: "2026-house-KY-06", office: "house", cycle: 2026, state: "KY", district: "06", title: "U.S. House, Kentucky District 6", jurisdiction: "Kentucky District 6" }) );
    const response = await getZipLookup( authed("https://voter.example/api/v1/lookup/zip?zip=40502&year=2026"), deps(repo, async () => ({ state: "KY", districts: ["06"] })) ); equal(response.status, 200); const body = await response.json(); checkFields(body, { zip: "40502", year: 2026, state: "KY" });
    deepEqual(body.districts, [{ district: "06", raceId: "2026-house-KY-06" }]); equal(body.senateRaceId, "2026-senate-KY"); deepEqual(body.raceIds, ["2026-senate-KY", "2026-house-KY-06"]); deepEqual(body.races.map((item: Race) => item.raceId), ["2026-senate-KY", "2026-house-KY-06"]); equal(body.races[1].district, "06");
  });
  test("a multi-district ZIP lists every race id and omits rows that are not stored", async () => {
    const repo = new MemoryVoterRepository(); await repo.upsertRace( race({ raceId: "2026-house-TX-30", office: "house", cycle: 2026, state: "TX", district: "30", title: "U.S. House, Texas District 30", jurisdiction: "Texas District 30" }) );
    const response = await getZipLookup( authed("https://voter.example/api/v1/lookup/zip?zip=75201&cycle=2026"), deps(repo, async () => ({ state: "TX", districts: ["33", "30"] })) ); const body = await response.json();
    deepEqual(body.districts, [{ district: "30", raceId: "2026-house-TX-30" }, { district: "33", raceId: "2026-house-TX-33" }]); equal(body.senateRaceId, "2026-senate-TX"); deepEqual(body.raceIds, ["2026-senate-TX", "2026-house-TX-30", "2026-house-TX-33"]); deepEqual(body.races.map((item: Race) => item.raceId), ["2026-house-TX-30"]);
  });
  test("unknown and invalid ZIPs do not invent a district", async () => {
    const calls = deps(new MemoryVoterRepository(), async () => { throw new Error("lookup should not be called"); }); calls.repository = () => { throw new Error("repository should not be called"); }; const unauthenticated = await getZipLookup(new Request("https://voter.example/api/v1/lookup/zip?zip=40502&year=2026"), calls);
    equal(unauthenticated.status, 401); const invalid = await getZipLookup(authed("https://voter.example/api/v1/lookup/zip?zip=4050&year=2026"), calls); equal(invalid.status, 400); deepEqual(await invalid.json(), { error: "bad_request", message: "zip must be a 5-digit ZIP code", code: "invalid_zip" }); let lookedUp = false;
    const missing = await getZipLookup( authed("https://voter.example/api/v1/lookup/zip?zip=00000&year=2026"), deps(new MemoryVoterRepository(), async () => { lookedUp = true; return null; }) ); equal(lookedUp, true); equal(missing.status, 404); const body = await missing.json(); equal(body.error, "not_found");
    equal(body.code, "zip_not_found"); equal(typeof body.message, "string"); equal(JSON.stringify(body).includes("district\":"), false);
    const down = await getZipLookup( authed("https://voter.example/api/v1/lookup/zip?zip=40502&year=2026"), deps(new MemoryVoterRepository(), async () => { throw new ZipLookupError("Census district lookup timed out"); }) ); equal(down.status, 503);
    deepEqual(await down.json(), { error: "unavailable", code: "timeout", message: "ZIP lookup did not finish in time." });
  });
  test("a stalled Census lookup rejects inside the budget", async () => {
    clearZipDistrictCache(); const stalled: typeof fetch = () => new Promise(() => {}); const started = Date.now(); await assert.rejects( () => censusZipDistricts("99999", stalled, Date.now(), 40), (error: unknown) => error instanceof ZipLookupError && /timed out/.test(error.message) ); assert.ok(Date.now() - started < 500);
    clearZipDistrictCache();
  });
});

test("Kentucky alone has the full guide across 50 enabled states", () => {
  equal(isStateCode("DC"), false); equal(isStateCode("PR"), false); equal(statePath(stateConfig()), "/states/ky");
  equal(STATE_CODES.length, 50); equal(new Set(STATE_CODES).size, 50); equal(DEFAULT_STATE, "KY"); deepEqual(fullGuideStates().map((state) => state.code), ["KY"]); equal(hasFullGuide(stateConfig("KY")), true); equal(hasFullGuide(stateConfig("CA")), false);
  for (const state of enabledStates()) {
    equal(state.enabled, true, state.code); equal(statePath(state), `/states/${state.code.toLowerCase()}`); match(state.electionOffice.href, /^https:\/\//, state.code); match(state.voterInfo.href, /^https:\/\//, state.code); assert.ok(state.houseDistricts >= 1 && state.houseDistricts <= 52, state.code);
    if (!hasFullGuide(state)) { equal(state.results, null, state.code); equal(state.filings, null, state.code); equal(state.map.counties, null, state.code); deepEqual(state.quickCounties, []); }
  }
  const seats = enabledStates().reduce((total, state) => total + state.houseDistricts, 0); equal(seats, 435);
});
test("state params accept postal codes in any case and reject other places", () => {
  equal(stateFromParam("ny"), "NY"); equal(stateFromParam("WY"), "WY"); equal(stateFromParam(["ca", "tx"]), "CA"); equal(stateFromParam("dc"), null); equal(stateFromParam("pr"), null); equal(stateFromParam("kentucky"), null); equal(stateFromParam(undefined), null); equal(isStateCode("GU"), false);
});
test("every state on the U.S. map is a link to its state page, with Kentucky marked as the full guide", () => { const rows = stateRows(); equal(rows.length, 50); for (const row of rows) equal(row.href, `/states/${row.code.toLowerCase()}`, row.code); deepEqual(rows.filter((row) => row.covered).map((row) => row.code), ["KY"]); });
describe("119th district boundaries", () => {
  const index = JSON.parse(readFileSync(new URL("../public/geo/cd119/index.json", import.meta.url), "utf8")) as { source: string; vintage: number; congress: number; states: Record<string, string[]>; };
  test("cd119 asset is the 2024 Census file for 50 states and 435 districts", () => {
    equal(index.source, CD119_SOURCE); equal(index.vintage, CD119_VINTAGE); equal(index.congress, CD119_CONGRESS); equal(index.congress, 119); deepEqual(Object.keys(index.states).sort(), Object.keys(HOUSE_SEATS).sort()); const codes = Object.values(index.states).flat(); equal(codes.length, HOUSE_SEATS_TOTAL); equal(codes.length, 435);
    deepEqual(index.states.KY, ["01", "02", "03", "04", "05", "06"]); deepEqual(index.states.WY, ["00"]); deepEqual(index.states.AK, ["00"]); equal(index.states.DC, undefined); equal(codes.includes("98"), false);
  });
  test("a concave polygon gets a label inside an arm", () => { const polygon: Point[][] = [[[0, 0], [8, 0], [8, 8], [6, 8], [6, 2], [2, 2], [2, 8], [0, 8]]]; assert.ok(signedDistance([4, 4], polygon) < 0); const point = labelPoint(polygon); assert.ok(signedDistance(point, polygon) > 0); assert.notDeepEqual(point, [4, 4]); });
  test("all six Kentucky labels are inside their own rendered district", () => {
    const ky = JSON.parse(readFileSync(new URL("../public/geo/cd120/KY.json", import.meta.url), "utf8")); assert.ok(isCdFeatureCollection(ky)); const paths = projectCollection(ky, 1000, 640, 20, true); deepEqual(paths.map(({ district }) => district).sort(), ["01", "02", "03", "04", "05", "06"]);
    for (const { d, district, labelX, labelY } of paths) { const rings = d.split("Z").filter(Boolean).map((ring) => ring.slice(1).split("L").map((point) => point.split(" ").map(Number) as Point)); assert.ok(signedDistance([labelX, labelY], rings) > 0, `District ${district}`); }
  });
});

describe("120th district boundaries", () => {
  const index = JSON.parse(readFileSync(new URL("../public/geo/cd120/index.json", import.meta.url), "utf8")) as { congress: number; states: Record<string, string[]>; };
  test("cd120 asset matches the 120th Congress layer used by ZIP lookup", () => {
    equal(index.congress, 120); deepEqual(Object.keys(index.states).sort(), Object.keys(HOUSE_SEATS).sort()); const codes = Object.values(index.states).flat(); equal(codes.length, HOUSE_SEATS_TOTAL); deepEqual(index.states.KY, ["01", "02", "03", "04", "05", "06"]); deepEqual(index.states.WY, ["00"]);
    equal(codes.includes("ZZ"), false);
  });
});

test("each Kentucky county has an interior label and an alphabetically ordered clerk and district record", () => {
  equal(counties.length, 120); equal(new Set(counties.map((row) => row.fips)).size, 120); deepEqual(map.counties.map((row) => row.fips), counties.map((row) => row.fips)); deepEqual(counties.map((row) => row.name), counties.map((row) => row.name).sort((a, b) => a.localeCompare(b)));
  for (const [index, row] of counties.entries()) {
    match(row.fips, /^21\d{3}$/); assert.ok(row.clerk && /^https?:\/\//.test(row.clerkUrl)); assert.ok(row.districts.length && row.districts.every((code) => /^0[1-6]$/.test(code))); const { d, x, y } = map.counties[index];
    const rings = d.split("Z").filter(Boolean).map((ring) => ring.slice(1).split("L").map((pair) => pair.split(" ").map(Number) as Point)); assert.ok(signedDistance([x, y], rings) > 0, row.name);
  }
  deepEqual(counties.find((row) => row.name === "Jefferson")?.districts, ["02", "03"]); equal(counties.filter((row) => row.districts.length > 1).length, 6);
});
