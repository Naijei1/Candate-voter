import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UsGeoMap, type GeoState } from "../src/components/tv/UsGeoMap";
import { stateRows } from "../src/components/tv/StateExplorer";
import { US_POSTALS, US_STATE_SHAPES } from "../src/lib/geo/us-states";

function render(states: GeoState[], zoomable: boolean): string {
  return renderToStaticMarkup(React.createElement(UsGeoMap, { states, zoomable, idBase: "t", label: "United States map." }));
}

test("the U.S. map draws every state's real outline, not a tile grid", () => {
  const rows = stateRows();
  assert.equal(rows.length, 50);
  const states = new Set([...US_POSTALS].filter((code) => code !== "DC"));
  assert.deepEqual(new Set(rows.map((row) => row.code)), states);
  const html = render(rows, true);
  assert.equal(html.match(/<path class="geo-p" d="M/g)?.length, 50);
  for (const shape of US_STATE_SHAPES) {
    if (states.has(shape.postal)) assert.ok(html.includes(`d="${shape.d}"`), shape.postal);
  }
  assert.match(html, /viewBox="0 0 960 600"/);
  assert.equal(existsSync("src/lib/geo/state-tiles.ts"), false);
  for (const file of ["src/components/tv/client/home/ElectionMap.tsx", "src/components/tv/StateExplorer.tsx", "src/app/globals.css"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /em-tile|stile|tgrid|one tile per state/, file);
  }
});

test("one state holds the tab stop and every state has a plain accessible name", () => {
  const rows = stateRows();
  const html = render(rows, true);
  assert.equal(html.match(/tabindex="0"/g)?.length, 1);
  assert.match(html, /id="t-KY"[^>]*tabindex="0"/);
  assert.match(html, /data-zoom=""[^>]*role="button"[^>]*aria-label="Kentucky: full ballot guide. Zoom in"/);
  assert.equal(html.match(/data-zoom=""/g)?.length, 1);
  assert.match(html, /href="\/states\/oh"[^>]*aria-label="Ohio: members of Congress and FEC filings. Open the state page"/);
  assert.match(html, /href="\/states\/wy"[^>]*aria-label="Wyoming: members of Congress and FEC filings. Open the state page"/);
  assert.equal(html.match(/<a [^>]*href="\/states\/[a-z]{2}"/g)?.length, 50);
  assert.match(html, /<g class="geo-ls" aria-hidden="true">/);
  assert.doesNotMatch(render(rows, false), /data-zoom|role="button"/);
});

test("the map draws hover and focus on the outline, and stills under reduced motion", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /\.geo-s:focus-visible \{ outline: none; \}/);
  assert.match(css, /\.geo-foc \{ stroke: var\(--focus\); stroke-width: 3\.5;/);
  assert.match(css, /\.geo-p \{[^}]*vector-effect: non-scaling-stroke;/);
  assert.match(css, /\.vs, \.ab-c, \.geo-g, \.geo-p, \.geo-l \{ transition: none; \}/);
  const controls = readFileSync("src/components/tv/client/UsGeoMapControls.tsx", "utf8");
  assert.match(controls, /prefers-reduced-motion: reduce/);
  assert.match(controls, /ArrowRight/);
  assert.match(controls, /:focus-visible/);
});
