import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { executeChatTool, CHAT_TOOL_SPECS } from "../src/lib/chat/tools";
import {
  DIRECTORY_SOURCES,
  GOVERNMENT_TYPES,
  PAGE_SIZE,
  cleanQuery,
  countByType,
  countyBoard,
  countyGovernment,
  directoryStateCodes,
  displayName,
  governmentSummary,
  governmentsHref,
  loadGovernments,
  searchGovernments,
  websiteHref,
} from "../src/lib/local/governments";
import { STATE_CODES } from "../src/lib/states";

const root = path.join(__dirname, "..");
const dataDir = path.join(root, "data", "local-governments");
const ctx = { repo: new MemoryVoterRepository(), env: {}, now: new Date("2026-12-08T12:00:00Z"), root: "https://voter.example" };

async function state(code: string) {
  const loading = loadGovernments(code);
  assert.ok(loading, code);
  return loading;
}

test("the directory covers all 50 states and matches Luke's workbook totals", () => {
  assert.deepEqual(directoryStateCodes().slice().sort(), [...STATE_CODES].sort());
  assert.equal(directoryStateCodes().length, 50);
  const files = readdirSync(dataDir).filter((name) => name !== "index.json");
  assert.equal(files.length, 50);
  const index = JSON.parse(readFileSync(path.join(dataDir, "index.json"), "utf8"));
  assert.equal(index.totals.rows, 93048);
  assert.equal(index.totals.counties, 3143);
  assert.equal(index.totals.boardOffices, 8592);
  assert.equal(index.totals.councilOffices, 8796);
  assert.equal(index.totals.county + index.totals.municipal + index.totals.township + index.totals.special + index.totals.school + index.totals["dependent-school"], 93048);
});

test("per-state files agree with the index, have unique Census IDs and consistent references", async () => {
  const seen = new Set<string>();
  let total = 0;
  for (const code of directoryStateCodes()) {
    const loaded = await state(code);
    const summary = governmentSummary(code);
    assert.ok(summary);
    assert.equal(loaded.file.rows.length, summary.total, code);
    total += loaded.file.rows.length;
    assert.equal(summary.byType.reduce((sum, item) => sum + item.count, 0), summary.total, code);
    for (const row of loaded.file.rows) {
      assert.ok(row[0].length > 0, `${code} name`);
      assert.ok(!seen.has(row[7]), `duplicate unit ${row[7]}`);
      seen.add(row[7]);
      assert.ok(row[1] >= -1 && row[1] < loaded.file.counties.length);
      assert.ok(row[2] >= 0 && row[2] < loaded.file.categories.length);
      assert.ok(row[10] < loaded.file.councils.length);
    }
  }
  assert.equal(total, 93048);
});

test("NACo-sourced governing-body labels are not republished", async () => {
  const index = JSON.parse(readFileSync("data/local-governments/index.json", "utf8")) as { sources: Array<{ id: string }> };
  assert.ok(!index.sources.some((source) => source.id === "naco"));
  for (const file of readdirSync("data/local-governments").filter((name) => /^[a-z]{2}\.json$/.test(name))) {
    const data = JSON.parse(readFileSync(`data/local-governments/${file}`, "utf8")) as { bases: string[] };
    assert.ok(data.bases.every((basis) => !/naco/i.test(basis)), `${file} still cites NACo`);
  }
  const ak = await state("AK");
  const aleutians = searchGovernments(ak, { q: "borough of aleutians east" }).items[0];
  assert.equal(aleutians?.body, null);
  assert.equal(aleutians?.basis, null);
});

test("Kentucky records keep the sheet's values, and blanks stay blank", async () => {
  const ky = await state("KY");
  const adair = searchGovernments(ky, { county: "Adair County", type: "county" });
  assert.equal(adair.total, 1);
  assert.equal(adair.items[0]?.rawName, "COUNTY OF ADAIR");
  assert.equal(adair.items[0]?.name, "County of Adair");
  assert.equal(adair.items[0]?.body, "Fiscal Court");
  assert.equal(adair.items[0]?.basis, "Kentucky Constitution §144");
  assert.equal(adair.items[0]?.website, "http://www.adairconnections.com/");
  const woodlawn = searchGovernments(ky, { q: "city of woodlawn" }).items[0];
  assert.equal(woodlawn?.website, null);
  assert.equal(woodlawn?.body, null);
  assert.equal(woodlawn?.county, "Campbell County");
  assert.equal(woodlawn?.dormant, false);
  assert.equal(countyGovernment(ky, "Adair County")?.id, adair.items[0]?.id);
});

test("search filters by name words, county and type, and paginates", async () => {
  const il = await state("IL");
  const all = searchGovernments(il);
  assert.equal(all.total, governmentSummary("IL")?.total);
  assert.equal(all.items.length, PAGE_SIZE);
  assert.equal(all.first, 1);
  assert.equal(all.last, PAGE_SIZE);
  const last = searchGovernments(il, { page: 9999 });
  assert.equal(last.page, last.pages);
  assert.ok(last.items.length > 0 && last.items.length <= PAGE_SIZE);
  const fire = searchGovernments(il, { q: "  FIRE  protection ", type: "special" });
  assert.ok(fire.total > 100);
  assert.ok(fire.items.every((item) => item.type === "special" && /fire/i.test(item.rawName + item.kind) && /protection/i.test(item.rawName + item.kind)));
  const byType = countByType(il, {});
  assert.equal(Object.values(byType).reduce((a, b) => a + b, 0), all.total);
  const schools = searchGovernments(il, { type: "school", pageSize: 100 });
  assert.ok(schools.items.some((item) => item.category === "dependent-school") || schools.total > 0);
  assert.equal(searchGovernments(il, { county: "No Such County" }).total, 0);
  assert.equal(searchGovernments(il, { type: "bogus" as never }).total, 0);
  assert.equal(searchGovernments(il, { q: "zzzzqqqq" }).total, 0);
  assert.equal(searchGovernments(il, { pageSize: 5000 }).items.length, 100);
});

test("school districts include the dependent systems and say which government they belong to", async () => {
  const nh = await state("NH");
  const laconia = searchGovernments(nh, { q: "laconia city school", type: "school" });
  assert.equal(laconia.total, 1);
  assert.equal(laconia.items[0]?.category, "dependent-school");
  assert.equal(laconia.items[0]?.parent, "Laconia");
  assert.equal(searchGovernments(nh, { q: "laconia city school", type: "special" }).total, 0);
  const independent = nh.file.rows.filter((row) => nh.file.categories[row[2]] === "school").length;
  const dependent = nh.file.rows.filter((row) => nh.file.categories[row[2]] === "dependent-school").length;
  assert.equal(dependent, 10);
  assert.ok(independent > 0);
  assert.equal(searchGovernments(nh, { type: "school" }).total, independent + dependent);
  assert.equal(countByType(nh, {}).school, independent + dependent);
  const dependents = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const result = searchGovernments(nh, { type: "school", pageSize: 100, page });
    pages = result.pages;
    dependents.push(...result.items.filter((item) => item.category === "dependent-school"));
  }
  assert.equal(dependents.length, dependent);
  assert.ok(dependents.every((item) => item.parent));
});

test("county boards and council offices come only from the sheet", async () => {
  const ca = await state("CA");
  const alameda = searchGovernments(ca, { q: "city of berkeley" }).items[0];
  assert.ok(alameda?.council);
  assert.ok(alameda.council.total >= 8);
  assert.ok(alameda.council.groups.some((group) => group.title === "Council Member" && group.seats >= 8));
  assert.ok(alameda.council.sources.every((url) => /^https?:\/\//.test(url)));
  const tn = await state("TN");
  const board = countyBoard(tn, "Anderson County");
  assert.ok(board && board.offices.length > 0);
  assert.ok(board.offices.every((office) => office.method === "elected" || office.method === "appointed"));
  assert.equal(countyBoard(tn, "Not A County"), null);
  const ky = await state("KY");
  assert.equal(countyBoard(ky, "Adair County"), null);
  assert.equal(governmentSummary("KY")?.countiesWithBoardOffices, 0);
});

test("names and website addresses are cleaned without inventing anything", () => {
  assert.equal(displayName("CITY OF O'FALLON"), "City of O'Fallon");
  assert.equal(displayName("INDEPENDENT SCHOOL DISTRICT NO. 12"), "Independent School District No. 12");
  assert.equal(displayName("WOODFORD COUNTY SOIL CONSERVATION DISTRICT"), "Woodford County Soil Conservation District");
  assert.equal(displayName("McLean County"), "McLean County");
  assert.equal(displayName("BELLEVUE INDEP SCH DIST"), "Bellevue Indep Sch Dist");
  assert.equal(displayName("FIRE DISTRICT II"), "Fire District II");
  assert.equal(websiteHref(""), null);
  assert.equal(websiteHref("www.example.org"), "http://www.example.org/");
  assert.equal(websiteHref("https://www.example.org/a"), "https://www.example.org/a");
  assert.equal(websiteHref("javascript:alert(1)"), null);
  assert.equal(websiteHref('x.org/"onmouseover="y'), null);
  assert.equal(cleanQuery("  a   b\n c "), "a b c");
  assert.equal(cleanQuery("x".repeat(500)).length, 80);
  assert.equal(cleanQuery(["a"]), "");
});

test("list links keep filters and drop empty ones", () => {
  assert.equal(governmentsHref("KY"), "/states/ky/local-governments");
  assert.equal(governmentsHref("KY", { county: "Adair County", type: "school", page: 2 }), "/states/ky/local-governments?county=Adair+County&type=school&page=2");
  assert.equal(governmentsHref("KY", { q: "", page: 1 }), "/states/ky/local-governments");
});

test("every source has a URL, license and as-of date", () => {
  assert.ok(DIRECTORY_SOURCES.length >= 4);
  for (const source of DIRECTORY_SOURCES) {
    assert.match(source.url, /^https:\/\//);
    assert.ok(source.license && source.asOf, source.id);
  }
  assert.equal(DIRECTORY_SOURCES[0]?.id, "census");
});

test("get_local_governments caps results, cites its sources and rejects bad input", async () => {
  assert.ok(CHAT_TOOL_SPECS.some((tool) => tool.name === "get_local_governments"));
  const big = await executeChatTool("get_local_governments", { state: "IL", limit: 10 }, ctx);
  assert.equal(big.ok, true);
  if (!big.ok) return;
  assert.equal((big.content.governments as unknown[]).length, 10);
  assert.equal(big.content.truncated, true);
  assert.ok((big.content.matches as number) > 6000);
  assert.deepEqual(Object.keys(big.content.stateTotals as object), GOVERNMENT_TYPES.map((type) => type.id));
  assert.ok(big.sources.some((source) => source.url === "https://www.census.gov/data/datasets/2026/econ/gus/public-use-files.html" && source.as_of === "2026-06-30"));
  assert.ok(big.sources.some((source) => source.url === "https://voter.example/states/il/local-governments"));

  const county = await executeChatTool("get_local_governments", { state: "tn", county: "anderson", type: "county" }, ctx);
  assert.equal(county.ok, true);
  if (!county.ok) return;
  assert.equal(county.records, 1);
  const board = county.content.countyBoard as { county: string; governingBody: string; offices: unknown[] };
  assert.equal(board.county, "Anderson County");
  assert.equal(board.governingBody, "County commission");
  assert.ok(board.offices.length > 0);
  assert.ok(county.sources.some((source) => source.url === "https://whogoverns.org/data"));
  assert.ok(county.sources.some((source) => source.url.includes("county=Anderson+County")));

  const named = await executeChatTool("get_local_governments", { state: "CA", name: "berkeley", type: "municipal" }, ctx);
  assert.equal(named.ok, true);
  if (named.ok) assert.ok((named.content.governments as Array<{ councilOffices: string[] | null }>).some((item) => item.councilOffices?.some((title) => title.startsWith("Council Member"))));

  const none = await executeChatTool("get_local_governments", { state: "KY", name: "zzzzqqqq" }, ctx);
  assert.equal(none.ok && none.records, 0);

  for (const input of [{}, { state: "DC" }, { state: "KY", type: "swamp" }, { state: "KY", county: "Nowhere" }, { state: "KY", limit: 11 }, { state: "KY", limit: 0 }, { state: "KY", name: "x".repeat(81) }, { state: "KY", county: 7 }]) {
    const result = await executeChatTool("get_local_governments", input, ctx);
    assert.equal(result.ok, false, JSON.stringify(input));
  }
  // Page state is used when the model leaves the state out.
  const page = await executeChatTool("get_local_governments", { type: "county" }, { ...ctx, state: "KY" });
  assert.equal(page.ok && page.content.state, "KY");
});

test("the 93,000-record directory stays out of the browser bundle", () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.tsx?$/.test(entry.name)) {
        const source = readFileSync(file, "utf8");
        if (/^["']use client["']/m.test(source) && /local\/governments|data\/local-governments/.test(source)) offenders.push(file);
      }
    }
  };
  walk(path.join(root, "src"));
  assert.deepEqual(offenders, []);
  const biggest = Math.max(...readdirSync(dataDir).map((name) => readFileSync(path.join(dataDir, name)).length));
  assert.ok(biggest < 700_000, `largest state file is ${biggest} bytes`);
});
