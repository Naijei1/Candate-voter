import { deepEqual, equal, ok } from "node:assert/strict";
import test from "node:test";
import { askContext, askHref, raceContext, raceLabel, statePrompts } from "../src/lib/askContext";

const national = ["Who are Ohio's U.S. Senators?", "Who has filed to run for the U.S. House in Texas?"];

test("race routes name House, Senate, at-large and compare children", () => {
  const house = askContext("/races/2026-house-NY-01", "", national);
  equal(house.label, "NY District 1");
  equal(house.raceId, "2026-house-NY-01");
  equal(house.state, "NY");
  deepEqual(house.prompts, ["Who holds this seat now?", "Who filed to run for this seat?"]);
  equal(askContext("/races/2026-house-NY-01/compare", "?a=1", national).key, house.key);
  equal(askContext("/races/2026-senate-KY", "", national).label, "Kentucky Senate");
  equal(askContext("/races/2026-house-WY-00", "", national).label, "Wyoming at-large");
  equal(raceLabel("2026-house-NY-01"), "NY District 1");
  equal(raceContext("2026-senate-KY")?.href, "/ask?race=2026-senate-KY");
});

test("state, local, query and fallback routes pick the planned context", () => {
  equal(askContext("/states/ny", "", national).label, "New York");
  deepEqual(askContext("/states/ny", "", national).prompts, statePrompts("NY"));
  equal(askContext("/states/ky/ballot", "", national).state, "KY");
  equal(askContext("/local/jefferson", "", national).label, "Kentucky");
  equal(askContext("/finance", "?state=OH", national).label, "Ohio");
  equal(askContext("/compare", "?state=ca", national).state, "CA");
  equal(askContext("/news", "?state=TX", national).state, "TX");
  equal(askContext("/races", "?state=NY", national).state, "NY");
  equal(askContext("/candidates", "?state=VT", national).state, "VT");
  equal(askContext("/officeholders", "?state=WA", national).state, "WA");
  equal(askContext("/local", "?state=KY", national).state, "KY");
  equal(askContext("/finance", "", national).label, "Campaign money");
  deepEqual(askContext("/finance", "", national).prompts.slice(0, 2), ["Where can I see campaign money reported to the FEC?", "What campaign money does THE VOTE show?"]);
  equal(askContext("/finance/candidates/H6NY25224", "", national).label, "Campaign money");
  equal(askContext("/compare", "", national).label, "Compare candidates");
  deepEqual(askContext("/compare", "", national).prompts.slice(0, 2), ["How do I open Compare for a race?", "What is on a federal race page?"]);
  equal(askContext("/candidates", "", national).label, "Candidates");
  equal(askContext("/candidates/H6NY25224", "", national).label, "Candidates");
  equal(askContext("/", "", national).label, "THE VOTE AI");
  equal(askContext("/ask", "", national).label, "THE VOTE AI");
});

test("invalid states and malformed race ids fall back to national chat", () => {
  equal(askContext("/states/zz", "", national).label, "THE VOTE AI");
  equal(askContext("/finance", "?state=ZZ", national).label, "Campaign money");
  equal(askContext("/races/not-a-race", "", national).label, "THE VOTE AI");
  equal(askContext("/races/2026-house-NY-99", "", national).label, "THE VOTE AI");
  equal(raceContext("bad"), null);
  equal(raceContext(""), null);
  ok(statePrompts("OH")[0]?.includes("Ohio"));
  equal(askHref({ raceId: "2026-house-NY-01" }, "Who holds this seat now?"), "/ask?race=2026-house-NY-01&q=Who+holds+this+seat+now%3F");
  equal(askHref({ state: "NY" }), "/ask?state=NY");
  equal(askHref({}), "/ask");
});
