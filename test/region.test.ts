import { zipLookupBody } from "../src/lib/api";
import { deepEqual, equal } from "node:assert/strict";
import test from "node:test";
import { countyRegions, districtRegions, stateRegions } from "../src/lib/geo";
import { districtLabel, districtNumber, normalizeRegionId, regionState } from "../src/lib/region";

test("normalize district aliases and reject invalid seats", () => {
  for (const value of ["ky-6", "KY06", "KY-06", "2026-house-KY-06"]) equal(normalizeRegionId("district", value), "KY-06");
  for (const value of [6, "6", "06"]) equal(normalizeRegionId("district", value, "KY"), "KY-06");
  for (const value of [0, "00", "AL", "at-large"]) equal(normalizeRegionId("district", value, "AK"), "AK-00");
  for (const value of ["KY07", "XX-01", "KY-00", "AK-01", "KY-AL", null]) equal(normalizeRegionId("district", value), null);
  equal(districtLabel("AK-00"), "At-large");
  equal(districtLabel("KY-06"), "District 6");
  equal(districtNumber("KY-06"), 6);
  equal(regionState("KY-06"), "KY");
});

test("normalize state and county identifiers", () => {
  equal(normalizeRegionId("state", " Ky "), "KY");
  equal(normalizeRegionId("state", "dc"), "DC");
  equal(normalizeRegionId("state", "XX"), null);
  for (const value of ["067", "67", 21067]) equal(normalizeRegionId("county", value, "KY"), "21067");
  equal(normalizeRegionId("county", "67"), null);
  equal(normalizeRegionId("county", "12abc"), null);
});

test("map builders provide canonical keys", () => {
  equal(stateRegions().regions.length, 50);
  equal(stateRegions().regions.some(row => row.id === "DC"), false);
  equal(countyRegions("ky").regions.length, 120);
  deepEqual(districtRegions("KY").regions.map(row => row.id), ["KY-01", "KY-02", "KY-03", "KY-04", "KY-05", "KY-06"]);
  deepEqual(districtRegions("AK").regions.map(row => row.id), ["AK-00"]);
});

test("40507 maps the supplied Kentucky district to KY-06", () => {
  const lookup = zipLookupBody({ zip: "40507", year: 2026, hit: { state: "KY", districts: ["6"] }, races: [] });
  deepEqual(lookup.districts, [{ district: "06", raceId: "2026-house-KY-06" }]);
  equal(normalizeRegionId("district", lookup.districts[0].raceId), "KY-06");
});
