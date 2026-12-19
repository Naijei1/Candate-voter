import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UsGeoMap, type GeoState } from "../src/components/tv/UsGeoMap";
import { stateRows } from "../src/components/tv/StateExplorer";
import { US_POSTALS, US_STATE_SHAPES } from "../src/lib/geo/us-states";

function render(states: GeoState[], zoomable: boolean): string { return renderToStaticMarkup(React.createElement(UsGeoMap, { states, zoomable, idBase: "t", label: "United States map." })); }

test("the U.S. map draws every state's real outline, not a tile grid", () => {
  const rows = stateRows();
  assert.equal(rows.length, 50);
  const states = new Set([...US_POSTALS].filter((code) => code !== "DC"));
  assert.deepEqual(new Set(rows.map((row) => row.code)), states);
  const html = render(rows, true);
  assert.equal(html.match(/<path class="geo-p" d="M/g)?.length, 50);
  for (const shape of US_STATE_SHAPES) { if (states.has(shape.postal)) assert.ok(html.includes(`d="${shape.d}"`), shape.postal); }
  assert.match(html, /viewBox="0 0 960 600"/);
});

test("one state holds the tab stop and every state has a plain accessible name", () => {
  const rows = stateRows();
  const html = render(rows, true);
  assert.equal(html.match(/tabindex="0"/g)?.length, 1);
  assert.match(html, /id="t-KY"[^>]*tabindex="0"/);
  assert.match(html, /data-zoom=""[^>]*role="button"[^>]*aria-label="Kentucky: full ballot guide. Zoom in"/);
  assert.equal(html.match(/data-zoom=""/g)?.length, 50);
  assert.match(html, /href="\/states\/oh"[^>]*aria-label="Ohio: U.S. House districts. Zoom in"/);
  assert.match(html, /href="\/states\/wy"[^>]*aria-label="Wyoming: U.S. House districts. Zoom in"/);
  assert.equal(html.match(/<a [^>]*href="\/states\/[a-z]{2}"/g)?.length, 50);
  assert.match(html, /<g class="geo-ls" aria-hidden="true">/);
  assert.doesNotMatch(render(rows, false), /data-zoom|role="button"/);
});

test("state aliases redirect permanently and unknown states stay missing", async () => {
  const { default: page } = await import("../src/app/states/[state]/page");
  for (const state of ["KY", "kentucky", "Kentucky"]) { await assert.rejects(page({ params: Promise.resolve({ state }) }), { digest: "NEXT_REDIRECT;replace;/states/ky;308;" }); }
  await assert.rejects(page({ params: Promise.resolve({ state: "ZZ" }) }), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});

test("the district action rejects unknown states and returns ordered Census shapes without database access during builds", async (t) => {
  const { districtMapFor } = await import("../src/lib/tv/district-map");
  const previous = process.env.NEXT_PHASE;
  t.after(() => { if (previous === undefined) delete process.env.NEXT_PHASE; else process.env.NEXT_PHASE = previous; });
  process.env.NEXT_PHASE = "phase-production-build";
  assert.equal(await districtMapFor("DC"), null);
  for (const row of stateRows()) {
    const map = await districtMapFor(row.code);
    assert.ok(map);
    assert.ok(map.districts.length);
    if (map.districts.length <= 8) assert.ok(map.districts.every((item) => item.labeled));
    if (row.code === "TX") { assert.ok(map.districts.some((item) => item.labeled)); assert.ok(map.districts.some((item) => !item.labeled)); }
    for (const [index, item] of map.districts.entries()) { assert.equal(item.district, map.districts.length === 1 ? "00" : String(index + 1).padStart(2, "0")); assert.match(item.d, /^M/); assert.deepEqual(item.candidates, []); }
  }
});
