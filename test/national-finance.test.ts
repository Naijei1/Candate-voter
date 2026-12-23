import { deepEqual, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { senateContestUp } from "../src/lib/model";
import { nationalMoney, nationalTicker, nationalTop } from "../src/lib/nationalFinance";

const STATES = new Set(["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]);
const data = JSON.parse(readFileSync("data/us-fec-totals.json", "utf8")) as {
  source: string;
  sourceUrl: string;
  sourceRows: number;
  through: string | null;
  barrThrough: string | null;
  totals: { receipts: number; disbursements: number; cash: number; campaigns: number };
  campaigns: Array<{ candidateId: string; committeeId: string; state: string; office: string; electionYear: number; receipts: number }>;
  top: { senate: Array<{ candidateId: string; receipts: number; state: string }>; house: Array<{ candidateId: string; receipts: number; state: string }> };
};

test("national finance rows use valid states, unique ids and no negative receipts", () => {
  match(data.source, /\bbulk\b/);
  match(data.source, /weball26\.zip/);
  match(data.source, /cn26\.zip/);
  match(data.source, /ccl26\.zip/);
  match(data.sourceUrl, /weball26\.zip$/);
  ok(data.through);
  equal(data.barrThrough, "2026-11-23");
  equal(data.campaigns.length, data.sourceRows);
  equal(data.totals.campaigns, data.sourceRows);
  equal(new Set(data.campaigns.map((row) => row.candidateId)).size, data.campaigns.length);
  for (const row of data.campaigns) {
    ok(STATES.has(row.state), row.state);
    ok(row.office === "S" || row.office === "H");
    equal(row.electionYear, 2026);
    ok(row.receipts > 0);
  }
  equal(data.campaigns.filter((row) => row.receipts < 0).length, 0);
});

test("national finance keeps Senate rows only in 2026 Senate states", () => {
  equal(data.campaigns.filter((row) => row.state === "NY" && row.office === "S").length, 0);
  for (const row of data.campaigns.filter((item) => item.office === "S")) {
    ok(senateContestUp(row.state, 2026), row.state);
  }
});

test("national finance counts each principal committee once", () => {
  const seen = new Map<string, string>();
  const ids = new Set(data.campaigns.map((row) => row.candidateId));
  for (const row of data.campaigns) {
    ok(row.committeeId, row.candidateId);
    match(row.committeeId, /^C\d{8}$/);
    equal(seen.has(row.committeeId), false, `${row.committeeId} ${seen.get(row.committeeId)} ${row.candidateId}`);
    seen.set(row.committeeId, row.candidateId);
  }
  equal(seen.size, data.campaigns.length);
  for (const [left, right] of [["H8NH01210", "S6NH00141"], ["H6FL06266", "S6FL00756"], ["H0KY06104", "S6KY00286"]]) {
    equal(ids.has(left) && ids.has(right), false, `${left} ${right}`);
  }
  for (const [houseId, senateId] of [["H6FL06266", "S6FL00756"], ["H0KY06104", "S6KY00286"], ["H2AR04083", "S4AR00103"]]) {
    equal(ids.has(senateId), true, senateId);
    equal(ids.has(houseId), false, houseId);
  }
});

test("national finance keeps 2026 Senate nominees and drops stale House IDs", () => {
  const ids = new Set(data.campaigns.map((row) => row.candidateId));
  const houseTop = new Set(data.top.house.map((row) => row.candidateId));
  const pappas = data.campaigns.find((row) => row.candidateId === "S6NH00141");
  const hinson = data.campaigns.find((row) => row.candidateId === "S6IA00314");
  ok(pappas);
  equal(pappas.office, "S");
  ok(hinson);
  equal(hinson.office, "S");
  equal(ids.has("H8NH01210"), false);
  equal(ids.has("H0IA01174"), false);
  equal(houseTop.has("H8NH01210"), false);
  equal(houseTop.has("H0IA01174"), false);
  for (const id of ["H4AZ07043", "H0CA27085", "H0IN09070", "H6IN03229"]) {
    equal(ids.has(id), false, id);
  }
});

test("national finance drops senators whose own seat is not up in 2026", () => {
  const ids = new Set(data.campaigns.map((row) => row.candidateId));
  for (const id of ["S2TX00312", "S4LA00065", "S4SC00240", "S0KY00156", "S0GA00559"]) {
    equal(ids.has(id), false, id);
  }
});

test("national finance helpers expose the stored totals and top lists", () => {
  const money = nationalMoney();
  equal(money.campaigns, data.totals.campaigns);
  equal(money.raised, data.totals.receipts);
  equal(nationalTop("senate").length, 10);
  equal(nationalTop("house").length, 10);
  ok(nationalTicker().length >= 10);
  deepEqual(nationalTop("senate").map((row) => row.candidateId), data.top.senate.map((row) => row.candidateId));
});
