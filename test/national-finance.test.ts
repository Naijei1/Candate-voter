import { deepEqual, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { nationalMoney, nationalTicker, nationalTop } from "../src/lib/nationalFinance";

const STATES = new Set(["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]);
const data = JSON.parse(readFileSync("data/us-fec-totals.json", "utf8")) as {
  source: string;
  sourceUrl: string;
  sourceRows: number;
  through: string | null;
  barrThrough: string | null;
  totals: { receipts: number; disbursements: number; cash: number; campaigns: number };
  campaigns: Array<{ candidateId: string; state: string; office: string; receipts: number }>;
  top: { senate: Array<{ candidateId: string; receipts: number; state: string }>; house: Array<{ candidateId: string; receipts: number; state: string }> };
};

test("national finance rows use valid states, unique ids and no negative receipts", () => {
  equal(data.source, "bulk");
  match(data.sourceUrl, /weball26\.zip$/);
  ok(data.through);
  equal(data.barrThrough, "2026-11-23");
  equal(data.campaigns.length, data.sourceRows);
  equal(data.totals.campaigns, data.sourceRows);
  equal(new Set(data.campaigns.map((row) => row.candidateId)).size, data.campaigns.length);
  for (const row of data.campaigns) {
    ok(STATES.has(row.state), row.state);
    ok(row.office === "S" || row.office === "H");
    ok(row.receipts > 0);
  }
  equal(data.campaigns.filter((row) => row.receipts < 0).length, 0);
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
