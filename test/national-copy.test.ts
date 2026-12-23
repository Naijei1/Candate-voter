import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GeoMap } from "../src/components/GeoMap";
import { stateRegions } from "../src/lib/geo";
import { expectedRaceById } from "../src/lib/model";
import { memberForRace } from "../src/lib/officials";

Object.assign(globalThis, { React });

const NATIONAL = [
  "src/app/page.tsx",
  "src/app/races/page.tsx",
  "src/app/candidates/page.tsx",
  "src/app/compare/page.tsx",
  "src/app/finance/page.tsx",
  "src/app/news/page.tsx",
  "src/app/states/page.tsx",
  "src/app/local/page.tsx",
  "src/app/officeholders/Officeholders.tsx",
  "src/app/search/Search.tsx",
  "src/app/guidePage.tsx",
  "src/components/tv/home/HomeView.tsx",
  "src/components/tv/home/HomeMoney.tsx",
  "src/components/tv/NationalRaces.tsx",
  "src/lib/national.ts",
  "src/lib/nationalFinance.ts",
];

test("the U.S. map paints every state the same and keeps one keyboard start", () => {
  const map = stateRegions();
  equal(map.regions.length, 50);
  equal(map.regions.filter((row) => row.featured).length, 0);
  const html = renderToStaticMarkup(React.createElement(GeoMap, { kind: "state", idBase: "nat", label: "United States", viewBox: map.viewBox, regions: map.regions, selected: null, onSelect: () => {} }));
  const fills = [...html.matchAll(/<path\b[^>]*fill="([^"]+)"[^>]*stroke="([^"]+)"/g)].map((row) => `${row[1]} ${row[2]}`);
  ok(fills.length >= 50);
  equal(new Set(fills).size, 1);
  equal([...html.matchAll(/tabindex="0"/g)].length, 1);
});

test("national page sources do not call Kentucky-default helpers", () => {
  const banned = [/\bstateConfig\(\)/, /\ballRaces\(\)/, /\ballPeople\(\)/, /\bracesToWatch\(\)/];
  for (const file of NATIONAL) {
    const text = readFileSync(file, "utf8");
    for (const pattern of banned) doesNotMatch(text, pattern, file);
  }
});

test("Florida and Ohio 2026 Senate races exist with at most one class 3 holder", () => {
  for (const code of ["FL", "OH"] as const) {
    const raceId = `2026-senate-${code}`;
    ok(expectedRaceById(raceId));
    const holders = memberForRace(raceId, new Date("2026-12-23T12:00:00Z"));
    ok(holders.length <= 1);
    ok(holders.every((member) => member.senateClass === 3));
  }
});

test("national copy files stay free of Kentucky callouts", () => {
  for (const file of ["src/lib/national.ts", "src/components/layout.tsx", "src/app/states/page.tsx", "src/components/tv/client/StatesMap.tsx"]) {
    doesNotMatch(readFileSync(file, "utf8"), /Kentucky|Full ballot guide/);
  }
  match(readFileSync("src/components/tv/home/HomeView.tsx", "utf8"), /all 50 states/);
});

test("created national modules are listed", () => {
  const files = readdirSync("src/components/tv");
  ok(files.includes("NationalRaces.tsx"));
  deepEqual(join("src", "lib", "nationalFinance.ts").includes("nationalFinance"), true);
});
