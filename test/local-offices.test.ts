import { pageSource } from "./helpers/source";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LOCAL_CATEGORIES, countyOffices, countySlug, localOfficeStates, localOffices } from "../src/lib/local/offices";
import { stateMap } from "../src/lib/geo/state-maps";

test("the local office inventory covers all 50 states in five filter groups", () => {
  assert.equal(localOfficeStates().length, 50);
  assert.deepEqual(LOCAL_CATEGORIES.map((row) => row.label), ["County", "City", "Judicial", "School", "Special Districts"]);
  for (const code of localOfficeStates()) {
    const state = localOffices(code);
    assert.ok(state, code);
    assert.ok(state.offices.length > 0, code);
    assert.equal(new Set(state.offices.map((office) => office.id)).size, state.offices.length, `${code} ids are unique`);
    for (const office of state.offices) assert.ok(LOCAL_CATEGORIES.some((row) => row.id === office.category), `${code} ${office.name}`);
  }
  assert.equal(localOffices("DC"), null);
  assert.equal(localOffices("ZZ"), null);
});

test("Kentucky lists its real county, city, judicial, school and special district offices", () => {
  const ky = localOffices("KY");
  assert.ok(ky);
  assert.equal(ky.name, "Kentucky");
  const names = (category: string) => ky.offices.filter((office) => office.category === category).map((office) => office.name);
  for (const office of ["County judge/executive", "County clerk", "Sheriff", "Jailer", "Coroner", "Property valuation administrator", "County attorney", "Circuit court clerk"]) {
    assert.ok(names("county").includes(office), office);
  }
  assert.ok(names("county").some((name) => /fiscal court/.test(name)));
  assert.ok(names("city").includes("Mayor"));
  assert.deepEqual(names("judicial"), ["Supreme Court justice", "Court of Appeals judge", "Circuit judge, including family court divisions", "District judge"]);
  assert.ok(names("school").includes("County or independent school district board of education member"));
  assert.deepEqual(names("special"), ["Conservation districts", "Drainage districts", "Fire Protection districts, Road districts", "Urban Service districts"]);
  const commonwealth = ky.offices.find((office) => office.name === "Commonwealth’s attorney");
  assert.equal(commonwealth?.note, "judicial circuit");
});

test("consolidated governments only appear for their own county", () => {
  const metro = (county: string) => countyOffices("KY", county).some((office) => /Louisville Metro/.test(office.name));
  const urban = (county: string) => countyOffices("KY", county).some((office) => /Lexington-Fayette/.test(office.name));
  assert.equal(metro("Jefferson"), true);
  assert.equal(metro("Marshall"), false);
  assert.equal(urban("Fayette"), true);
  assert.equal(urban("Jefferson"), false);
  assert.ok(countyOffices("KY", "Marshall").some((office) => office.name === "Jailer"));
});

test("boroughs and parishes sit with counties", () => {
  assert.ok(localOffices("AK")?.offices.some((office) => office.category === "county" && /^Borough/.test(office.name)));
  assert.ok((localOffices("LA")?.offices.filter((office) => office.category === "county").length ?? 0) > 0);
});

test("every Kentucky county has a local page and a clerk link, and no invented candidates", () => {
  const counties = stateMap().counties;
  assert.equal(counties.length, 120);
  assert.equal(new Set(counties.map((county) => countySlug(county.name))).size, 120);
  assert.equal(countySlug("McCracken"), "mccracken");
  assert.ok(counties.every((county) => county.clerkUrl?.startsWith("https://") || county.clerkUrl?.startsWith("http://")));
  assert.ok(stateMap().clerkSource?.startsWith("https://elect.ky.gov/"));
  const page = pageSource("local/[county]");
  const cards = readFileSync("src/components/tv/client/LocalOffices.tsx", "utf8");
  assert.match(page, /Official county clerk ballots/);
  assert.match(page, /<NextNote>/);
  assert.doesNotMatch(cards, /className="soon"/);
  assert.doesNotMatch(page + cards, /Candidate name|Jane Doe|John Doe/);
});
