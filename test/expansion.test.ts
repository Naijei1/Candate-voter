import assert from "node:assert/strict";
import test from "node:test";
import { congressionalDistricts } from "../src/lib/geo/congressional-district";
import { emptyPlace, placeSearch, sanitizePlace } from "../src/lib/place/selection";
import { parseFollowType } from "../src/lib/users/follows";

test("a selected place never keeps a street address", () => {
  const place = sanitizePlace({ state: "ky", year: "2026", zip: "40502", district: "06", address: "100 Main St", street: "100 Main St" });
  assert.deepEqual(place, { state: "KY", year: 2026, zip: "40502", district: "06" });
  assert.equal(placeSearch(place).includes("Main"), false);
  assert.equal(JSON.stringify(emptyPlace()).includes("address"), false);
});

test("census district codes are read without the matched address", () => { const districts = congressionalDistricts({ result: { addressMatches: [ { matchedAddress: "100 MAIN ST", geographies: { "120th Congressional Districts": [{ CD120: "06" }] } }, { geographies: { "120th Congressional Districts": [{ CD120: "06" }] } } ] } }); assert.deepEqual(districts, ["06", "06"]); });

test("issue follows are recognized", () => { assert.equal(parseFollowType("issue"), "issue"); });
