import { Button } from "../src/components/ui/Button";
import { styles } from "./helpers/styles";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UsGeoMap } from "../src/components/tv/UsGeoMap";
import { stateRows } from "../src/components/tv/StateExplorer";
import { FederalMap } from "../src/components/tv/client/home/FederalMap";

const css = styles;

test("the danger button variant sets its own background and has a hover state", () => {
  const block = /\.ui-btn--danger\s*\{([^}]*)\}/.exec(css);
  assert.ok(block, ".ui-btn--danger rule exists");
  assert.match(block[1], /background:/);
  assert.match(css, /\.ui-btn--danger:hover/);
  assert.match(block[1], /background:\s*transparent/);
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

test("text-only news cards stretch and pin metadata below the headline", () => {
  const block = /\.nf-card:not\(\.has-img\)[^{]*\{([^}]*)\}/.exec(css);
  assert.ok(block);
  assert.match(block[1], /border-left: 4px solid #3C5AA6/);
  assert.match(block[1], /height: 100%/);
  assert.match(css, /\.nf-card:not\(\.has-img\) \.nf-m \{ margin-top: auto; \}/);
  assert.match(css, /\.nf-card:not\(\.has-img\) \.nf-f \{ margin-top: 0; \}/);
});

test("FederalMap offers a working retry after a failed load", (t) => {
  const updates: unknown[] = [];
  const values = [null, "", 0];
  t.mock.method(React, "useRef", () => ({ current: null }));
  t.mock.method(React, "useEffect", () => {});
  t.mock.method(React, "useState", () => [values.shift(), (value: unknown) => {
    updates.push(typeof value === "function" ? value(0) : value);
  }]);
  const tree = FederalMap({ state: { code: "OH", name: "Ohio", href: "/states/oh", covered: false }, back: () => {} });
  function clickRetry(node: React.ReactNode): boolean {
    return React.Children.toArray(node).some((child) => {
      if (!React.isValidElement<{ children?: React.ReactNode; onClick?: () => void }>(child)) return false;
      if (child.type === Button && child.props.children === "Try again") {
        child.props.onClick?.();
        return true;
      }
      return clickRetry(child.props.children);
    });
  }
  assert.ok(clickRetry(tree));
  assert.deepEqual(updates, [undefined, 1]);
});

test("the More menu hides its decorative triangle from screen readers", () => {
  const nav = readFileSync("src/components/tv/client/PrimaryNav.tsx", "utf8");
  assert.match(nav, /<DropdownMenu label="More" trigger=\{<>More <span aria-hidden="true">▾<\/span><\/>\}/);
});
