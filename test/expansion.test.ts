import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { congressionalDistricts } from "../src/lib/geo/congressional-district";
import { emptyPlace, placeSearch, sanitizePlace } from "../src/lib/place/selection";
import { averagePolls, type Poll } from "../src/lib/polls/model";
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
  assert.match(readFileSync("src/components/site/ZipSearch.tsx", "utf8"), /do not save it/);
});

test("poll averages stay empty until polls exist", () => {
  assert.equal(averagePolls([]), null);
  const poll: Poll = {
    pollId: "fixture",
    raceId: "2026-senate-KY",
    pollster: "Fixture",
    sponsor: null,
    fieldStart: "2026-09-01",
    fieldEnd: "2026-09-02",
    sampleSize: 400,
    marginOfError: 4.9,
    population: "likely voters",
    sourceUrl: "https://example.com/poll",
    results: [
      { label: "A", percent: 40 },
      { label: "B", percent: 60 },
    ],
  };
  assert.equal(averagePolls([poll])?.[0]?.label, "B");

});

test("news feed choices and issue follows still work", () => {
  assert.equal(parseFollowType("issue"), "issue");
  const store = readFileSync("src/lib/users/store.ts", "utf8");
  assert.match(store, /sk: "FEED"/);
  const feed = readFileSync("src/app/api/news/feed/route.ts", "utf8");
  assert.match(feed, /getNewsFeed/);
  assert.match(feed, /saveNewsFeed/);
  const guide = readFileSync("src/components/guide/GuideFlow.tsx", "utf8");
  assert.match(guide, /seedIssues: true/);
  assert.match(guide, /\/api\/v1\/me\/preferences/);
  const judicial = readFileSync("src/app/states/[state]/page.tsx", "utf8");
  assert.doesNotMatch(judicial, /LocalTemplate|<nav className="filters"/);
  assert.equal(judicial.includes("Jane Doe"), false);
});

test("keyboard focus stays visible on the map and in the header", () => {
  // v12: the header is light and uses the global ring; district and county maps draw focus on the shape itself.
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /:focus-visible \{ outline: 3px solid var\(--focus\);/);
  assert.match(css, /\.kymap a:focus-visible \{ outline: none; \}\s*\.kymap a:focus-visible \.d \{ stroke: var\(--focus\); stroke-width: 4; \}/);
  // v15: the U.S. map is real state outlines; focus is redrawn on the outline, never a browser rectangle.
  assert.match(css, /\.geo-s:focus-visible \{ outline: none; \}/);
  assert.match(css, /\.geo-foc \{ stroke: var\(--focus\);/);
});
