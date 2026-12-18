import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UsGeoMap } from "../src/components/tv/UsGeoMap";
import { stateRows } from "../src/components/tv/StateExplorer";
import { FederalMap } from "../src/components/tv/client/home/FederalMap";

const css = readFileSync("src/app/globals.css", "utf8");

test("the danger button variant sets its own background and has a hover state", () => {
  const block = /\.btn\.danger \{([^}]*)\}/.exec(css);
  assert.ok(block, ".btn.danger rule exists");
  assert.match(block[1], /background:/);
  assert.match(css, /\.btn\.danger:hover/);
  assert.match(css, /\.btn \{[^}]*background: transparent/);
});

test("map hover fill stays available for pointer devices and not for touch", () => {
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\) \{ \.geo-s:hover \.geo-p/);
});

test("the highlight layer is its own group inside the zoomed map group, before the labels", () => {
  const html = renderToStaticMarkup(React.createElement(UsGeoMap, { states: stateRows(), zoomable: true, idBase: "t", label: "Map." }));
  const overlay = html.indexOf('<g class="geo-ovl"');
  const labels = html.indexOf('<g class="geo-ls"');
  assert.ok(overlay > 0 && labels > overlay);
  assert.match(html, /<g class="geo-ovl" aria-hidden="true"><\/g>/);
  const controls = readFileSync("src/components/tv/client/UsGeoMapControls.tsx", "utf8");
  assert.match(controls, /querySelector<SVGGElement>\("\.geo-ovl"\)/);
  assert.match(controls, /if \(!onZoom\) return;/);
});

test("a state district map reserves its stage while the districts load", () => {
  const html = renderToStaticMarkup(React.createElement(FederalMap, { state: { code: "OH", name: "Ohio", href: "/states/oh", covered: false }, back: () => {} }));
  assert.match(html, /class="em-stage"><div class="em-zoom em-wait"/);
  assert.match(html, /Loading districts/);
});

test("state alias redirects keep the query string", async () => {
  const { NextRequest } = await import("next/server");
  const { middleware } = await import("../src/middleware");
  const ky = await middleware(new NextRequest("https://voter.naijei.com/states/KY?view=congressional"));
  assert.equal(ky.status, 308);
  assert.equal(ky.headers.get("location"), "https://voter.naijei.com/states/ky?view=congressional");
  const ny = await middleware(new NextRequest("https://voter.naijei.com/states/New%20York"));
  assert.equal(ny.headers.get("location"), "https://voter.naijei.com/states/ny");
  const canonical = await middleware(new NextRequest("https://voter.naijei.com/states/ky?view=congressional"));
  assert.equal(canonical.headers.get("location"), null);
  const unknown = await middleware(new NextRequest("https://voter.naijei.com/states/zz"));
  assert.equal(unknown.headers.get("location"), null);
});

test("text-only news cards size to their content instead of stretching into an empty gap", () => {
  const block = /\.nf-card:not\(\.has-img\)[^{]*\{([^}]*)\}/.exec(css);
  assert.ok(block);
  assert.match(block[1], /align-self: start/);
  assert.match(block[1], /height: auto/);
  assert.match(css, /\.nf-card:not\(\.has-img\) \.nf-f \{ margin-top: 0; \}/);
});
