import assert from "node:assert/strict";
import test from "node:test";
import { ageLabel } from "../src/lib/format";
import { profileFor, profileRecordDate } from "../src/lib/site/profiles";

const now = new Date("2026-11-23T18:00:00Z");

test("a profile citation uses the newest record date shown for that person", () => {
  assert.equal(profileRecordDate(profileFor("S6KY00286")), "2026-11-22");
  assert.equal(profileRecordDate({ ...profileFor("S6KY00286"), votes: [], website: null, bio: { text: "U.S. Representative, Kentucky, with a sourced biography.", sourceName: "Office", sourceUrl: "https://example.com", sourceDate: "2026-09-16" }, endorsements: [], education: [], career: [], results: [], social: [] }), "2026-09-16");
});

test("recent feed dates read as an age and older dates keep the calendar day", () => {
  assert.equal(ageLabel("2026-11-23", now), "today");
  assert.equal(ageLabel("2026-11-22", now), "1 day ago");
  assert.equal(ageLabel("2026-11-20", now), "3 days ago");
  assert.equal(ageLabel("2026-01-01", now), "Jan 1, 2026");
});
