import { pageSource } from "./helpers/source";
import { styles } from "./helpers/styles";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

test("census district codes are read without the matched address", () => {
  const districts = congressionalDistricts({
    result: {
      addressMatches: [
        { matchedAddress: "100 MAIN ST", geographies: { "120th Congressional Districts": [{ CD120: "06" }] } },
        { geographies: { "120th Congressional Districts": [{ CD120: "06" }] } },
      ],
    },
  });
  assert.deepEqual(districts, ["06", "06"]);
  const source = readFileSync("src/lib/geo/address-district.ts", "utf8");
  assert.equal(source.includes("localStorage"), false);
  assert.equal(source.includes("PutCommand"), false);
});

test("news feed choices and issue follows still work", () => {
  assert.equal(parseFollowType("issue"), "issue");
  const store = readFileSync("src/lib/users/store.ts", "utf8");
  assert.match(store, /sk: "FEED"/);
  const feed = readFileSync("src/app/api/news/feed/route.ts", "utf8");
  assert.match(feed, /getNewsFeed/);
  assert.match(feed, /saveNewsFeed/);
  const judicial = pageSource("states/[state]");
  assert.doesNotMatch(judicial, /LocalTemplate|<nav className="filters"/);
  assert.equal(judicial.includes("Jane Doe"), false);
});

test("keyboard focus stays visible on the map and in the header", () => {
  const css = styles;
  assert.match(css, /:focus-visible \{ outline: 3px solid var\(--focus\);/);
  assert.match(css, /\.kymap a:focus-visible \{ outline: none; \}\s*\.kymap a:focus-visible \.d \{ stroke: var\(--focus\); stroke-width: 4; \}/);
  assert.match(css, /\.geo-s:focus-visible \{ outline: none; \}/);
  assert.match(css, /\.geo-foc \{ stroke: var\(--focus\);/);
});
