import assert, { equal, deepEqual, match } from "node:assert/strict";
import path from "node:path";
import test, { describe } from "node:test";
import counties from "../data/ky-counties.json";
import map from "../public/geo/counties/KY.json";
import { readFileSync, readdirSync } from "node:fs";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { executeChatTool, CHAT_TOOL_SPECS } from "../src/lib/chat/tools";
import { DIRECTORY_SOURCES, GOVERNMENT_TYPES, PAGE_SIZE, cleanQuery, countByType, countyBoard, countyGovernment, directoryStateCodes, displayName, governmentSummary, governmentsHref, loadGovernments, searchGovernments, websiteHref } from "../src/lib/local/governments";
import { STATE_CODES, DEFAULT_STATE, enabledStates, federalRaceIds, houseDistrictCodes, isStateCode, mentionedHouseDistrict, stateConfig, statePath, fullGuideStates, hasFullGuide, stateForFederalRaceId, stateFromParam, mapHintsFor } from "../src/lib/states";
import { LOCAL_CATEGORIES, countyOffices, countySlug, localOfficeStates, localOffices } from "../src/lib/local/offices";
import { stateMap } from "../src/lib/geo/state-maps";
import { makeRace as race } from "./fixtures/factories";
import { type ApiDeps } from "../src/lib/api/deps";
import { getZipLookup } from "../src/lib/api/handlers";
import { llmsText } from "../src/lib/api/llms";
import { openApiDocument } from "../src/lib/api/openapi-document";
import { parseZipLookupQuery } from "../src/lib/api/zip-query";
import { ZipLookupError, censusZipDistricts, clearZipDistrictCache, resolveDistricts } from "../src/lib/geo/zip-districts";
import { type Race } from "../src/lib/types";
import { KY_FEDERAL_RACES, KY_RESULTS_SOURCE } from "../src/lib/site/certified-results";
import { KY_RESULTS_LINKS, kentuckyResultsPhase } from "../src/lib/site/ky-results";
import { followReturnPath } from "../src/lib/auth/guards";
import { CHAT_SYSTEM_PROMPT, VOTING_ADVICE_MARKDOWN } from "../src/lib/chat/pipeline";
import { askSampleQuestions, askIntro, clarifyRaceMarkdown, federalAskQuestions } from "../src/lib/chat/scope";
import { stateRows } from "../src/components/tv/StateExplorer";
import { labelPoint, signedDistance, type Point } from "../src/lib/geo/label-point";
import { HOUSE_SEATS, HOUSE_SEATS_TOTAL } from "../src/lib/data/at-large";
import { CD119_CONGRESS, CD119_SOURCE, CD119_VINTAGE, districtCodeForMap, districtHasCandidates, isCdFeatureCollection, projectCollection, raceForDistrict } from "../src/lib/geo/cd119";
import { checkFields } from "./harness";

describe("Local governments", () => {
  const root = path.join(__dirname, ".."); const dataDir = path.join(root, "data", "local-governments"); const ctx = { repo: new MemoryVoterRepository(), env: {}, now: new Date("2026-12-08T12:00:00Z"), root: "https://voter.example" };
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
  test("NACo-sourced governing-body labels are not republished", async () => {
    const index = JSON.parse(readFileSync("data/local-governments/index.json", "utf8")) as { sources: Array<{ id: string }> }; assert.ok(!index.sources.some((source) => source.id === "naco"));
    for (const file of readdirSync("data/local-governments").filter((name) => /^[a-z]{2}\.json$/.test(name))) { const data = JSON.parse(readFileSync(`data/local-governments/${file}`, "utf8")) as { bases: string[] }; assert.ok(data.bases.every((basis) => !/naco/i.test(basis)), `${file} still cites NACo`); }
    const ak = await state("AK"); const aleutians = searchGovernments(ak, { q: "borough of aleutians east" }).items[0]; equal(aleutians?.body, null); equal(aleutians?.basis, null);
  });
  test("Kentucky records keep the sheet's values, and blanks stay blank", async () => {
    const ky = await state("KY"); const adair = searchGovernments(ky, { county: "Adair County", type: "county" }); equal(adair.total, 1); equal(adair.items[0]?.rawName, "COUNTY OF ADAIR"); equal(adair.items[0]?.name, "County of Adair"); equal(adair.items[0]?.body, "Fiscal Court");
    equal(adair.items[0]?.basis, "Kentucky Constitution §144"); equal(adair.items[0]?.website, "http://www.adairconnections.com/"); const woodlawn = searchGovernments(ky, { q: "city of woodlawn" }).items[0]; equal(woodlawn?.website, null); equal(woodlawn?.body, null); equal(woodlawn?.county, "Campbell County");
    equal(woodlawn?.dormant, false); equal(countyGovernment(ky, "Adair County")?.id, adair.items[0]?.id);
  });
  test("search filters by name words, county and type, and paginates", async () => {
    const il = await state("IL"); const all = searchGovernments(il); equal(all.total, governmentSummary("IL")?.total); equal(all.items.length, PAGE_SIZE); equal(all.first, 1); equal(all.last, PAGE_SIZE); const last = searchGovernments(il, { page: 9999 }); equal(last.page, last.pages);
    assert.ok(last.items.length > 0 && last.items.length <= PAGE_SIZE); const fire = searchGovernments(il, { q: "  FIRE  protection ", type: "special" }); assert.ok(fire.total > 100);
    assert.ok(fire.items.every((item) => item.type === "special" && /fire/i.test(item.rawName + item.kind) && /protection/i.test(item.rawName + item.kind))); const byType = countByType(il, {}); equal(Object.values(byType).reduce((a, b) => a + b, 0), all.total); const schools = searchGovernments(il, { type: "school", pageSize: 100 });
    assert.ok(schools.items.some((item) => item.category === "dependent-school") || schools.total > 0); equal(searchGovernments(il, { county: "No Such County" }).total, 0); equal(searchGovernments(il, { type: "bogus" as never }).total, 0); equal(searchGovernments(il, { q: "zzzzqqqq" }).total, 0);
    equal(searchGovernments(il, { pageSize: 5000 }).items.length, 100);
  });
  test("school districts include the dependent systems and say which government they belong to", async () => {
    const nh = await state("NH"); const laconia = searchGovernments(nh, { q: "laconia city school", type: "school" }); equal(laconia.total, 1); equal(laconia.items[0]?.category, "dependent-school"); equal(laconia.items[0]?.parent, "Laconia"); equal(searchGovernments(nh, { q: "laconia city school", type: "special" }).total, 0);
    const independent = nh.file.rows.filter((row) => nh.file.categories[row[2]] === "school").length; const dependent = nh.file.rows.filter((row) => nh.file.categories[row[2]] === "dependent-school").length; equal(dependent, 10); assert.ok(independent > 0);
    equal(searchGovernments(nh, { type: "school" }).total, independent + dependent); equal(countByType(nh, {}).school, independent + dependent); const dependents = [];
    for (let page = 1, pages = 1; page <= pages; page++) { const result = searchGovernments(nh, { type: "school", pageSize: 100, page }); pages = result.pages; dependents.push(...result.items.filter((item) => item.category === "dependent-school")); }
    equal(dependents.length, dependent); assert.ok(dependents.every((item) => item.parent));
  });
  test("county boards and council offices come only from the sheet", async () => {
    const ca = await state("CA"); const alameda = searchGovernments(ca, { q: "city of berkeley" }).items[0]; assert.ok(alameda?.council); assert.ok(alameda.council.total >= 8); assert.ok(alameda.council.groups.some((group) => group.title === "Council Member" && group.seats >= 8));
    assert.ok(alameda.council.sources.every((url) => /^https?:\/\//.test(url))); const tn = await state("TN"); const board = countyBoard(tn, "Anderson County"); assert.ok(board && board.offices.length > 0); assert.ok(board.offices.every((office) => office.method === "elected" || office.method === "appointed"));
    equal(countyBoard(tn, "Not A County"), null); const ky = await state("KY"); equal(countyBoard(ky, "Adair County"), null); equal(governmentSummary("KY")?.countiesWithBoardOffices, 0);
  });
  test("names and website addresses are cleaned without inventing anything", () => {
    equal(displayName("CITY OF O'FALLON"), "City of O'Fallon"); equal(displayName("INDEPENDENT SCHOOL DISTRICT NO. 12"), "Independent School District No. 12"); equal(displayName("WOODFORD COUNTY SOIL CONSERVATION DISTRICT"), "Woodford County Soil Conservation District"); equal(displayName("McLean County"), "McLean County");
    equal(displayName("BELLEVUE INDEP SCH DIST"), "Bellevue Indep Sch Dist"); equal(displayName("FIRE DISTRICT II"), "Fire District II"); equal(websiteHref(""), null); equal(websiteHref("www.example.org"), "http://www.example.org/"); equal(websiteHref("https://www.example.org/a"), "https://www.example.org/a");
    equal(websiteHref("javascript:alert(1)"), null); equal(websiteHref('x.org/"onmouseover="y'), null); equal(cleanQuery("  a   b\n c "), "a b c"); equal(cleanQuery("x".repeat(500)).length, 80); equal(cleanQuery(["a"]), "");
  });
  test("list links keep filters and drop empty ones", () => {
    equal(governmentsHref("KY"), "/states/ky/local-governments"); equal(governmentsHref("KY", { county: "Adair County", type: "school", page: 2 }), "/states/ky/local-governments?county=Adair+County&type=school&page=2"); equal(governmentsHref("KY", { q: "", page: 1 }), "/states/ky/local-governments");
  });
  test("every source has a URL, license and as-of date", () => { assert.ok(DIRECTORY_SOURCES.length >= 4); for (const source of DIRECTORY_SOURCES) { match(source.url, /^https:\/\//); assert.ok(source.license && source.asOf, source.id); } equal(DIRECTORY_SOURCES[0]?.id, "census"); });
  test("get_local_governments caps results, cites its sources and rejects bad input", async () => {
    assert.ok(CHAT_TOOL_SPECS.some((tool) => tool.name === "get_local_governments")); const big = await executeChatTool("get_local_governments", { state: "IL", limit: 10 }, ctx); equal(big.ok, true); if (!big.ok) return; equal((big.content.governments as unknown[]).length, 10); equal(big.content.truncated, true);
    assert.ok((big.content.matches as number) > 6000); deepEqual(Object.keys(big.content.stateTotals as object), GOVERNMENT_TYPES.map((type) => type.id)); assert.ok(big.sources.some((source) => source.url === "https://www.census.gov/data/datasets/2026/econ/gus/public-use-files.html" && source.as_of === "2026-06-30"));
    assert.ok(big.sources.some((source) => source.url === "https://voter.example/states/il/local-governments")); const county = await executeChatTool("get_local_governments", { state: "tn", county: "anderson", type: "county" }, ctx); equal(county.ok, true); if (!county.ok) return; equal(county.records, 1);
    const board = county.content.countyBoard as { county: string; governingBody: string; offices: unknown[] }; equal(board.county, "Anderson County"); equal(board.governingBody, "County commission"); assert.ok(board.offices.length > 0); assert.ok(county.sources.some((source) => source.url === "https://whogoverns.org/data"));
    assert.ok(county.sources.some((source) => source.url.includes("county=Anderson+County"))); const named = await executeChatTool("get_local_governments", { state: "CA", name: "berkeley", type: "municipal" }, ctx); equal(named.ok, true);
    if (named.ok) assert.ok((named.content.governments as Array<{ councilOffices: string[] | null }>).some((item) => item.councilOffices?.some((title) => title.startsWith("Council Member")))); const none = await executeChatTool("get_local_governments", { state: "KY", name: "zzzzqqqq" }, ctx); equal(none.ok && none.records, 0);
    for (const input of [{}, { state: "DC" }, { state: "KY", type: "swamp" }, { state: "KY", county: "Nowhere" }, { state: "KY", limit: 11 }, { state: "KY", limit: 0 }, { state: "KY", name: "x".repeat(81) }, { state: "KY", county: 7 }]) {
      const result = await executeChatTool("get_local_governments", input, ctx); equal(result.ok, false, JSON.stringify(input));
    }
    const page = await executeChatTool("get_local_governments", { type: "county" }, { ...ctx, state: "KY" }); equal(page.ok && page.content.state, "KY");
  });
  test("each state directory stays under the size budget", () => { const biggest = Math.max(...readdirSync(dataDir).map((name) => readFileSync(path.join(dataDir, name)).length)); assert.ok(biggest < 700_000, `largest state file is ${biggest} bytes`); });
});

test("the local office inventory covers all 50 states in five filter groups", () => {
  equal(localOfficeStates().length, 50); deepEqual(LOCAL_CATEGORIES.map((row) => row.label), ["County", "City", "Judicial", "School", "Special Districts"]);
  for (const code of localOfficeStates()) {
    const state = localOffices(code); assert.ok(state, code); assert.ok(state.offices.length > 0, code); equal(new Set(state.offices.map((office) => office.id)).size, state.offices.length, `${code} ids are unique`);
    for (const office of state.offices) assert.ok(LOCAL_CATEGORIES.some((row) => row.id === office.category), `${code} ${office.name}`);
  }
  equal(localOffices("DC"), null); equal(localOffices("ZZ"), null);
});
test("Kentucky lists its real county, city, judicial, school and special district offices", () => {
  const ky = localOffices("KY"); assert.ok(ky); equal(ky.name, "Kentucky"); const names = (category: string) => ky.offices.filter((office) => office.category === category).map((office) => office.name);
  for (const office of ["County judge/executive", "County clerk", "Sheriff", "Jailer", "Coroner", "Property valuation administrator", "County attorney", "Circuit court clerk"]) { assert.ok(names("county").includes(office), office); }
  assert.ok(names("county").some((name) => /fiscal court/.test(name))); assert.ok(names("city").includes("Mayor")); deepEqual(names("judicial"), ["Supreme Court justice", "Court of Appeals judge", "Circuit judge, including family court divisions", "District judge"]);
  assert.ok(names("school").includes("County or independent school district board of education member")); deepEqual(names("special"), ["Conservation districts", "Drainage districts", "Fire Protection districts, Road districts", "Urban Service districts"]);
  const commonwealth = ky.offices.find((office) => office.name === "Commonwealth’s attorney"); equal(commonwealth?.note, "judicial circuit");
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
  test("census lookup reads a ZCTA, drops the neighboring state, and caches", async () => {
    clearZipDistrictCache(); let calls = 0;
    const fetchImpl: typeof fetch = async (input) => {
      calls += 1; const url = String(input); if (url.includes("/2/query")) { match(url, /40502/); return Response.json({ features: [ { attributes: { ZCTA5: "40502", INTPTLAT: "+38.028", INTPTLON: "-084.504" }, geometry: { rings: [[[-84.5, 38], [-84.4, 38], [-84.4, 38.1], [-84.5, 38]]] } } ] }); }
      if (url.includes("/80/query")) { return Response.json({ features: [{ attributes: { STATE: "21", STUSAB: "KY" } }] }); }
      if (url.includes("/54/query")) { return Response.json({ features: [{ attributes: { STATE: "21", CD120: "06", GEOID: "2106" } }, { attributes: { STATE: "47", CD120: "05", GEOID: "4705" } }] }); }
      throw new Error(`unexpected ${url}`);
    };
    const hit = await censusZipDistricts("40502", fetchImpl); deepEqual(hit, { state: "KY", districts: ["06"] }); const again = await censusZipDistricts("40502", fetchImpl); deepEqual(again, hit); equal(calls, 3); clearZipDistrictCache();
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
  test("an empty ZCTA is a miss and a Census error is not cached", async () => {
    clearZipDistrictCache(); let emptyCalls = 0; const empty: typeof fetch = async () => { emptyCalls += 1; return Response.json({ features: [] }); }; equal(await censusZipDistricts("00000", empty), null); equal(await censusZipDistricts("00000", empty), null); equal(emptyCalls, 1); let failures = 0;
    const down: typeof fetch = async () => { failures += 1; return new Response("no", { status: 503 }); }; await assert.rejects(() => censusZipDistricts("40502", down), ZipLookupError); await assert.rejects(() => censusZipDistricts("40502", down), ZipLookupError); equal(failures, 2); clearZipDistrictCache();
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
  test("delegate districts use at-large 00 and have no Senate id", async () => {
    const response = await getZipLookup( authed("https://voter.example/api/v1/lookup/zip?zip=20001&year=2026"), deps(new MemoryVoterRepository(), async () => ({ state: "DC", districts: ["00"] })) ); const body = await response.json(); equal(body.state, "DC"); equal(body.senateRaceId, null);
    deepEqual(body.districts, [{ district: "00", raceId: "2026-house-DC-00" }]); deepEqual(body.raceIds, ["2026-house-DC-00"]); deepEqual(body.races, []);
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
  test("openapi and llms.txt document ZIP lookup and the scoreboard fields", () => {
    const spec = openApiDocument("https://voter.example"); for (const pattern of [ /\/api\/v1\/lookup\/zip:/, /zip: "40502"/, /senateRaceId: "2026-senate-KY"/, /Plain scoreboard fields/, /no per-race `candidateCount`/ ]) match(spec, pattern); equal(spec.includes("GOOGLE_CIVIC_API_KEY"), false);
    const text = llmsText({ origin: "https://voter.example", basePath: "" }); match(text, /\/api\/v1\/lookup\/zip\?zip=40502&year=2026/);
  });
  test("ZIP matches resolve Kentucky guide races and nationwide federal races", async () => {
    const { zipMatch } = await import("../src/components/tv/client/home/Locate"); const { zipRaceIndex } = await import("../src/lib/tv/home"); const races = zipRaceIndex(); const repo = new MemoryVoterRepository();
    await repo.upsertRace( race({ raceId: "2026-senate-OH", office: "senate", cycle: 2026, state: "OH", title: "U.S. Senate, Ohio", jurisdiction: "Ohio" }) );
    await repo.upsertRace( race({ raceId: "2026-house-OH-03", office: "house", cycle: 2026, state: "OH", district: "03", title: "U.S. House, Ohio District 3", jurisdiction: "Ohio District 3" }) );
    for (const [zip, state, district] of [["40502", "KY", "06"], ["43215", "OH", "03"]]) {
      const response = await getZipLookup( authed(`https://voter.example/api/v1/lookup/zip?zip=${zip}&year=2026`), deps(repo, async () => ({ state, districts: [district] })) ); equal(response.status, 200); const payload = await response.json(); const match = zipMatch(payload, races); assert.ok(match);
      if (state === "KY") {
        assert.ok("raceIds" in match); deepEqual(match.raceIds, ["2026-senate-KY", "2026-house-KY-06"]); for (const id of match.raceIds) assert.ok(races[id].people.some(person => person.won && person.partyTag));
      } else {
        deepEqual(match, { label: "ZIP 43215 is in Ohio’s 3rd Congressional District.", outside: "OH", races: [ { raceId: "2026-senate-OH", title: "U.S. Senate, Ohio" }, { raceId: "2026-house-OH-03", title: "U.S. House, Ohio District 3" } ] });
      }
    }
  });
  test("invalid and unknown ZIP codes return no race links", async () => {
    for (const zip of ["abc", "123", "00000"]) { const response = await getZipLookup( authed(`https://voter.example/api/v1/lookup/zip?zip=${zip}&year=2026`), deps(new MemoryVoterRepository(), async () => null) ); equal(response.status, zip === "00000" ? 404 : 400); equal((await response.json()).raceIds, undefined); }
  });
});

test("all 50 states are enabled and Kentucky is the default", () => {
  equal(DEFAULT_STATE, "KY"); equal(enabledStates().length, 50); equal(enabledStates()[0]?.code, "AL"); equal(enabledStates().at(-1)?.code, "WY"); equal(isStateCode("KY"), true); equal(isStateCode("OH"), true); equal(isStateCode("DC"), false); equal(isStateCode("PR"), false); equal(statePath(stateConfig()), "/states/ky");
});
test("registry reproduces the Kentucky race ids and results links", () => {
  deepEqual([...KY_FEDERAL_RACES], [ "2026-senate-KY", "2026-house-KY-01", "2026-house-KY-02", "2026-house-KY-03", "2026-house-KY-04", "2026-house-KY-05", "2026-house-KY-06" ]); deepEqual([...KY_FEDERAL_RACES], federalRaceIds(stateConfig("KY"))); equal(KY_RESULTS_SOURCE, "KY State Board of Elections");
  equal(KY_RESULTS_LINKS[1].href, "https://elect.ky.gov/results/2020-2029/Pages/2026.aspx"); equal(KY_RESULTS_LINKS[0].href, "https://vrsws.sos.ky.gov/liveresults/");
});
test("at-large states use district 00", () => { const atLarge = { ...stateConfig(), houseDistricts: 1 }; deepEqual(houseDistrictCodes(atLarge), ["00"]); deepEqual(federalRaceIds(atLarge, 2028), ["2028-senate-KY", "2028-house-KY-00"]); });
test("poll closing follows both Kentucky time zones", () => { equal(kentuckyResultsPhase(new Date("2026-11-03T22:30:00Z")), "before"); equal(kentuckyResultsPhase(new Date("2026-11-03T23:30:00Z")), "partial"); equal(kentuckyResultsPhase(new Date("2026-11-04T00:30:00Z")), "closed"); });
test("Ask copy defaults to Kentucky and the district check reads Kentucky", () => {
  equal(askIntro(), "Ask about Kentucky’s races."); equal(clarifyRaceMarkdown(), "This guide covers Kentucky. Which race should I look at?\n\nI can list who officially filed to run. For example, U.S. Senate or U.S. House District 3.");
  equal(VOTING_ADVICE_MARKDOWN, "I can't tell you who to vote for. I can show who filed for each race, who holds office now and what they've reported."); match(CHAT_SYSTEM_PROMPT, /all 50 states/); match(CHAT_SYSTEM_PROMPT, /Kentucky/);
  deepEqual(askSampleQuestions(), [ "Who is running for U.S. Senate in Kentucky?", "Who is running in District 3?", "What did Kentucky candidates say about health care?" ]); equal(mentionedHouseDistrict("Who is running in District 3?"), "3"); equal(mentionedHouseDistrict("district 03"), "3");
  equal(mentionedHouseDistrict("District 6"), "6"); equal(mentionedHouseDistrict("District 7"), null); equal(mentionedHouseDistrict("District 10"), null);
});
test("follow return paths come from enabled states", () => { equal(followReturnPath("/states/ky"), "/states/ky"); equal(followReturnPath("/states/oh"), "/states/oh"); equal(followReturnPath("/states/dc"), null); });

test("the registry lists the 50 states, AL to WY, and Kentucky alone has the full guide", () => {
  equal(STATE_CODES.length, 50); equal(new Set(STATE_CODES).size, 50); equal(DEFAULT_STATE, "KY"); deepEqual(fullGuideStates().map((state) => state.code), ["KY"]); equal(hasFullGuide(stateConfig("KY")), true); equal(hasFullGuide(stateConfig("CA")), false);
  for (const state of enabledStates()) {
    equal(state.enabled, true, state.code); equal(statePath(state), `/states/${state.code.toLowerCase()}`); match(state.electionOffice.href, /^https:\/\//, state.code); match(state.voterInfo.href, /^https:\/\//, state.code); assert.ok(state.houseDistricts >= 1 && state.houseDistricts <= 52, state.code);
    if (!hasFullGuide(state)) { equal(state.results, null, state.code); equal(state.filings, null, state.code); equal(state.map.counties, null, state.code); deepEqual(state.quickCounties, []); }
  }
  const seats = enabledStates().reduce((total, state) => total + state.houseDistricts, 0); equal(seats, 435);
});
test("state facts for Kentucky, California, New York, Texas and Wyoming", () => {
  equal(stateConfig("KY").houseDistricts, 6); equal(stateConfig("CA").houseDistricts, 52); equal(stateConfig("NY").houseDistricts, 26); equal(stateConfig("TX").houseDistricts, 38); equal(stateConfig("WY").houseDistricts, 1); deepEqual(federalRaceIds(stateConfig("WY"), 2026), ["2026-senate-WY", "2026-house-WY-00"]);
  equal(federalRaceIds(stateConfig("CA"), 2026).at(-1), "2026-house-CA-52"); equal(stateForFederalRaceId("2026-house-TX-38")?.code, "TX"); equal(stateForFederalRaceId("2026-house-TX-39"), null); equal(stateForFederalRaceId("2026-house-WY-00")?.code, "WY"); equal(stateForFederalRaceId("2026-house-NY-00"), null);
  equal(stateForFederalRaceId("2026-senate-DC"), null);
});
test("state params accept postal codes in any case and reject other places", () => {
  equal(stateFromParam("ny"), "NY"); equal(stateFromParam("WY"), "WY"); equal(stateFromParam(["ca", "tx"]), "CA"); equal(stateFromParam("dc"), null); equal(stateFromParam("pr"), null); equal(stateFromParam("kentucky"), null); equal(stateFromParam(undefined), null); equal(isStateCode("GU"), false);
});
test("every state on the U.S. map is a link to its state page, with Kentucky marked as the full guide", () => { const rows = stateRows(); equal(rows.length, 50); for (const row of rows) equal(row.href, `/states/${row.code.toLowerCase()}`, row.code); deepEqual(rows.filter((row) => row.covered).map((row) => row.code), ["KY"]); });
test("each state page has a local office inventory, a news directory and a section to land on", () => {
  const news = JSON.parse(readFileSync("data/state-news-sources.json", "utf8")) as Record<string, unknown>; for (const code of STATE_CODES) { assert.ok(localOffices(code)?.offices.length, code); assert.ok(news[stateConfig(code).name], code); }
});
test("Ask suggestions for a state without the full guide only ask what its records answer", () => {
  const ny = federalAskQuestions(stateConfig("NY")); deepEqual(ny, [ "Who are New York's U.S. Senators?", "Who has filed to run for the U.S. House in New York?", "What local offices do voters elect in New York?", "Where can I find New York's official election website?" ]);
  match(federalAskQuestions(stateConfig("WY"))[1] ?? "", /Wyoming's at-large U\.S\. House seat/); for (const question of ny) assert.doesNotMatch(question, /Kentucky|Barr|Comer|District 6|stand on/);
});

describe("119th district boundaries", () => {
  const index = JSON.parse(readFileSync(new URL("../public/geo/cd119/index.json", import.meta.url), "utf8")) as { source: string; vintage: number; congress: number; states: Record<string, string[]>; };
  test("cd119 asset is the 2024 Census file for 50 states and 435 districts", () => {
    equal(index.source, CD119_SOURCE); equal(index.vintage, CD119_VINTAGE); equal(index.congress, CD119_CONGRESS); equal(index.congress, 119); deepEqual(Object.keys(index.states).sort(), Object.keys(HOUSE_SEATS).sort()); const codes = Object.values(index.states).flat(); equal(codes.length, HOUSE_SEATS_TOTAL); equal(codes.length, 435);
    deepEqual(index.states.KY, ["01", "02", "03", "04", "05", "06"]); deepEqual(index.states.WY, ["00"]); deepEqual(index.states.AK, ["00"]); equal(index.states.DC, undefined); equal(codes.includes("98"), false);
  });
  test("district join uses raceId and does not treat at-large 01 as 00", () => {
    equal(districtCodeForMap("KY", "1"), "01"); equal(districtCodeForMap("WY", "00"), "00"); equal(districtCodeForMap("WY", "01"), null); equal(districtCodeForMap("DC", "00"), null);
    const filed: Race = { raceId: "2026-house-KY-01", office: "house", cycle: 2026, state: "KY", district: "01", title: "U.S. House, Kentucky District 1", jurisdiction: "Kentucky District 1", sourceUrl: null, updatedAt: "2026-10-01T00:00:00.000Z" };
    const empty: Race = { ...filed, raceId: "2026-house-KY-02", district: "02", empty: true, updatedAt: null };
    const atLarge: Race = { raceId: "2026-house-WY-00", office: "house", cycle: 2026, state: "WY", district: "00", title: "U.S. House, Wyoming at-large", jurisdiction: "Wyoming at-large", sourceUrl: null, updatedAt: null, empty: true }; const legacy: Race = { ...atLarge, raceId: "2026-house-WY-01", district: "01" };
    equal(raceForDistrict([filed, empty], "KY", "01")?.raceId, "2026-house-KY-01"); equal(districtHasCandidates(raceForDistrict([filed, empty], "KY", "01")), true); equal(raceForDistrict([filed, empty], "KY", "02")?.raceId, "2026-house-KY-02"); equal(districtHasCandidates(raceForDistrict([empty], "KY", "02")), false);
    equal(raceForDistrict([atLarge], "WY", "00")?.raceId, "2026-house-WY-00"); equal(raceForDistrict([legacy], "WY", "00"), null); equal(raceForDistrict([legacy], "WY", "01"), null); equal(raceForDistrict([filed], "KY", "03"), null); equal(districtHasCandidates({ ...filed, hasCandidates: false }), false);
    equal(districtHasCandidates(empty), false); const idaho01: Race = { ...empty, raceId: "2026-house-ID-01", state: "ID", district: "01", title: "U.S. House, Idaho District 1", jurisdiction: "Idaho District 1", hasCandidates: false }; const idaho02: Race = { ...idaho01, raceId: "2026-house-ID-02", district: "02" };
    equal(districtHasCandidates(idaho01), false); equal(districtHasCandidates(idaho02), false);
  });
  test("a district feature projects to an even-odd path", () => {
    const collection = { type: "FeatureCollection" as const, features: [ { type: "Feature" as const, properties: { district: "01", state: "KY" }, geometry: { type: "Polygon" as const, coordinates: [[[-89, 39], [-82, 39], [-82, 36], [-89, 36], [-89, 39]]] } } ] }; equal(isCdFeatureCollection(collection), true);
    const drawn = projectCollection(collection, 200, 100, 10); equal(drawn.length, 1); equal(drawn[0]?.district, "01"); match(drawn[0]?.d ?? "", /^M/); match(drawn[0]?.d ?? "", /Z$/); const ky = JSON.parse(readFileSync(new URL("../public/geo/cd119/KY.json", import.meta.url), "utf8")); equal(isCdFeatureCollection(ky), true);
    if (!isCdFeatureCollection(ky)) return; const paths = projectCollection(ky); deepEqual(paths.map((item) => item.district), ["01", "02", "03", "04", "05", "06"]); assert.ok(paths.every((item) => item.d.includes("M") && item.d.includes("Z")));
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
  test("district map hints vary by state", () => {
    const kentucky = mapHintsFor("KY"); equal(kentucky.fitPad, 4); equal(kentucky.localLatitude, true); deepEqual([...kentucky.compactLabelDistricts], ["03"]); equal(kentucky.hideHouseLegend, true); const other = mapHintsFor("OH"); equal(other.fitPad, 20); equal(other.localLatitude, false);
    deepEqual([...other.compactLabelDistricts], []); equal(other.hideHouseLegend, false);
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
