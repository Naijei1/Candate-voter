import { pageSource } from "./helpers/source";
import { styles } from "./helpers/styles";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("public shell scrolls and keeps large navigation targets", () => {
  const css = styles;
  for (const pattern of [
    /env\(safe-area-inset-top/, /env\(safe-area-inset-bottom/, /min-height:\s*44px/, /font-size:\s*18px/,
  ]) assert.match(css, pattern);
  assert.equal(/body\s*\{[^}]*overflow:\s*hidden/.test(css), false);
  assert.equal(/\.national-shell/.test(css), false);
  assert.match(css, /color-scheme: dark;/);
  const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /colorScheme: "dark"/);
  assert.match(layout, /data-theme="dark"/);
  assert.match(layout, /themeColor: "#14171A"/);
});

test("race and candidate pages return to the state journey", () => {
  const race = pageSource("races/[raceId]");
  const candidate = pageSource("candidates/[candidateId]");
  const compare = pageSource("races/[raceId]/compare");
  assert.match(race, /label: "Election Map"/);
  assert.match(race, /label: "Federal"/);
  assert.match(candidate, /MY_RACES_CRUMB/);
  assert.match(compare, /MY_RACES_CRUMB/);
  assert.match(race, /Compare \{lastName\(pair\[0\]\.name\)\} and \{lastName\(pair\[1\]\.name\)\}/);
  assert.match(race, /<RaceAsk /);
  assert.match(race, /<FollowButton /);
  assert.match(compare, /\{ href: `\/races\/\$\{race\.raceId\}`, label: race\.title \}/);
  assert.equal(compare.includes("Sample candidate"), false);
  assert.match(candidate, /<FollowButton /);
  assert.match(candidate, /Filed to run/);
  assert.match(candidate, /profile\.votes\.length > 0/);
  assert.doesNotMatch(candidate, /No legislative record/);
  assert.match(candidate, /website \?/);
  assert.equal(candidate.includes("Form {filing.formType}"), false);
  assert.equal(race.includes("Back to map"), false);
});
