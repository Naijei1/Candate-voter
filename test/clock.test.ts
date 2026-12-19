import { deepEqual, equal, match } from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ElectionClock } from "@/components/tv/client/ElectionClock";
import { clockState, countdownParts, phaseLabel } from "@/lib/clock";

Object.assign(globalThis, { React });

const start = Date.parse("2026-11-03T05:00:00Z");
const end = Date.parse("2026-11-04T05:00:00Z");
const nextElection = Date.parse("2028-11-07T05:00:00Z");
const december = Date.parse("2026-12-19T05:00:00Z");

for (const [phase, now, target, next, label] of [
  ["pre", start - 1000, start, 2026, "Countdown to Election Day · Nov 3, 2026"],
  ["day", start, end, 2026, "Election Day Live"],
  ["post", december, nextElection, 2028, "2026 General · Certified · Next federal election Nov 7, 2028"],
] as const) {
  test(`ElectionClock renders the ${phase} phase and target`, context => {
    const state = clockState(now);
    deepEqual(state, { phase, cycle: 2026, target, next });
    equal(phaseLabel(state, true), label);
    context.mock.method(React, "useSyncExternalStore", () => now);
    const html = renderToStaticMarkup(React.createElement(ElectionClock, { cycle: 2026, certified: true }));
    equal(html.includes(label), true);
    equal(html.includes("until midnight ET"), phase === "day");
    const cells = [...html.matchAll(/<b>(\d+)<\/b>/g)].map(hit => Number(hit[1]));
    deepEqual(cells, Object.values(countdownParts(target - now)));
  });
}

test("live coverage ends at Eastern midnight and respects pending certification", () => {
  equal(clockState(end - 1).phase, "day");
  const state = clockState(end);
  equal(state.phase, "post");
  equal(state.target, nextElection);
  match(phaseLabel(state, false), /Results pending certification/);
});

test("countdown clamps, truncates fractions and carries whole units", () => {
  for (const [ms, days, hours, minutes, seconds] of [
    [-1000, 0, 0, 0, 0], [0, 0, 0, 0, 0], [999, 0, 0, 0, 0],
    [1000, 0, 0, 0, 1], [60000, 0, 0, 1, 0], [3600000, 0, 1, 0, 0],
    [86399999, 0, 23, 59, 59], [86400000, 1, 0, 0, 0], [183845000, 2, 3, 4, 5],
  ]) {
    deepEqual(countdownParts(ms), { days, hours, minutes, seconds });
  }
});

test("the 2029 clock shows the 2028 election and counts down to 2030", () => {
  const state = clockState(Date.parse("2029-01-01T12:00:00Z"));
  deepEqual(state, { phase: "post", cycle: 2028, next: 2030, target: Date.parse("2030-11-05T05:00:00Z") });
  equal(phaseLabel(state, false), "2028 General · Results pending certification · Next federal election Nov 5, 2030");
});
