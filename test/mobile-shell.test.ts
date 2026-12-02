import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("public shell scrolls and keeps large navigation targets", () => {
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(css, /env\(safe-area-inset-top/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /font-size:\s*18px/);
  assert.equal(/body\s*\{[^}]*overflow:\s*hidden/.test(css), false);
  assert.equal(/\.national-shell/.test(css), false);
  // v15 is dark only: the root carries data-theme="dark" and the browser chrome matches the navy background.
  assert.match(css, /color-scheme: dark;/);
  const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /colorScheme: "dark"/);
  assert.match(layout, /data-theme="dark"/);
  assert.match(layout, /themeColor: "#0A1A33"/);
});

test("race and candidate pages return to the state journey", () => {
  const race = readFileSync(new URL("../src/app/races/[raceId]/page.tsx", import.meta.url), "utf8");
  const candidate = readFileSync(
    new URL("../src/app/candidates/[candidateId]/page.tsx", import.meta.url),
    "utf8",
  );
  const compare = readFileSync(
    new URL("../src/app/races/[raceId]/compare/page.tsx", import.meta.url),
    "utf8",
  );
  // v13: crumbs lead back to My races at the saved county; compare and follow controls are the shared tv components.
  // v15 phase 2 (Slide 24): the race page crumbs follow the map path, Election Map → Federal → the race.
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
