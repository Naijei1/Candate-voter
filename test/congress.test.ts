import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildCongressDataset,
  datasetProblems,
  LEGISLATORS_PROJECT_URL,
  type CongressDataset,
} from "../src/lib/congress/legislators";
import { CONGRESS_SOURCE, delegationFor, memberForRace, seatLabel } from "../src/lib/congress/officeholders";
import { STATE_CODES } from "../src/lib/states";

const now = new Date("2026-12-02T12:00:00Z");
const dataset = JSON.parse(readFileSync("data/us-congressional-officeholders.json", "utf8")) as CongressDataset;

test("the checked-in members of Congress file names its public source and passes its sanity checks", () => {
  assert.equal(dataset.source, "unitedstates/congress-legislators");
  assert.equal(dataset.projectUrl, LEGISLATORS_PROJECT_URL);
  assert.equal(dataset.license, "CC0-1.0");
  assert.match(dataset.retrievedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(datasetProblems(dataset), []);
  assert.equal(CONGRESS_SOURCE.retrievedAt, dataset.retrievedAt);
  for (const member of dataset.members) {
    assert.ok((STATE_CODES as readonly string[]).includes(member.state), member.name);
    assert.match(member.party, /^(?:Democratic|Republican|Independent|[A-Z][a-z]+)/);
    assert.notEqual(member.party, "Democrat");
    if (member.url) assert.match(member.url, /^https:\/\//);
  }
});

test("every state has two senators and its apportioned House seats, filled or vacant", () => {
  for (const code of STATE_CODES) {
    const delegation = delegationFor(code, now);
    assert.equal(delegation.senators.length, 2, code);
    const seats = delegation.representatives.length + delegation.vacantDistricts.length;
    assert.ok(seats >= 1, code);
  }
});

test("delegation lookups for Kentucky, California, New York, Texas and Wyoming", () => {
  const ky = delegationFor("KY", now);
  assert.deepEqual(ky.senators.map((member) => member.name).sort(), ["Mitch McConnell", "Rand Paul"]);
  assert.equal(ky.representatives.length + ky.vacantDistricts.length, 6);
  assert.ok(ky.representatives.some((member) => member.name === "Morgan McGarvey" && member.district === 3 && member.party === "Democratic"));

  const ca = delegationFor("CA", now);
  assert.equal(ca.senators.length, 2);
  assert.equal(ca.representatives.length + ca.vacantDistricts.length, 52);

  const ny = delegationFor("NY", now);
  assert.equal(ny.representatives.length + ny.vacantDistricts.length, 26);

  const tx = delegationFor("TX", now);
  assert.equal(tx.representatives.length + tx.vacantDistricts.length, 38);

  const wy = delegationFor("WY", now);
  assert.deepEqual(wy.senators.map((member) => member.name).sort(), ["Cynthia M. Lummis", "John Barrasso"]);
  assert.equal(wy.representatives.length, 1);
  assert.equal(wy.representatives[0]?.district, 0);
  assert.equal(seatLabel(wy.representatives[0]!), "U.S. Representative, at-large");
  assert.equal(memberForRace("2026-house-WY-00", now)[0]?.name, wy.representatives[0]?.name);
  // 2026 is a regular Class 2 Senate election, so the Wyoming Senate race names only its Class 2 holder.
  assert.deepEqual(memberForRace("2026-senate-WY", now).map((member) => member.name), ["Cynthia M. Lummis"]);
});

test("buildCongressDataset keeps only 50-state members with complete current terms", () => {
  const term = (extra: Record<string, unknown>) => ({ start: "2025-01-03", end: "2027-01-03", party: "Democrat", url: "https://example.house.gov", ...extra });
  const built = buildCongressDataset({
    retrievedAt: "2026-12-02T00:00:00.000Z",
    current: [
      { id: { bioguide: "A000001", fec: ["H0KY03001"] }, name: { official_full: "Ada Example" }, terms: [term({ type: "rep", state: "KY", district: 3 })] },
      { id: { bioguide: "B000002" }, name: { first: "Bea", last: "Example" }, terms: [term({ type: "sen", state: "WY", class: 1, party: "Republican" })] },
      { id: { bioguide: "C000003" }, name: { official_full: "Delegate Example" }, terms: [term({ type: "rep", state: "DC", district: 0 })] },
      { id: {}, name: { official_full: "No Id" }, terms: [term({ type: "rep", state: "OH", district: 1 })] },
    ],
    social: [{ id: { bioguide: "A000001" }, social: { twitter: "adaexample" } }],
  });
  assert.deepEqual(built.members.map((member) => member.name), ["Ada Example", "Bea Example"]);
  const ada = built.members.find((member) => member.bioguide === "A000001");
  assert.equal(ada?.party, "Democratic");
  assert.equal(ada?.district, 3);
  assert.equal(ada?.social.twitter, "adaexample");
  assert.ok(datasetProblems(built).length > 0, "a two-member file fails the size check");
});
