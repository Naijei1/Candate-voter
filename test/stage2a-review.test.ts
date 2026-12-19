import { Button } from "../src/components/ui/Button";
import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UsGeoMap } from "../src/components/tv/UsGeoMap";
import { stateRows } from "../src/components/tv/StateExplorer";
import { FederalMap } from "../src/components/tv/client/home/FederalMap";

test("the highlight layer is its own group inside the zoomed map group, before the labels", () => {
  const html = renderToStaticMarkup(React.createElement(UsGeoMap, { states: stateRows(), zoomable: true, idBase: "t", label: "Map." }));
  const overlay = html.indexOf('<g class="geo-ovl"');
  const labels = html.indexOf('<g class="geo-ls"');
  assert.ok(overlay > 0 && labels > overlay);
  assert.match(html, /<g class="geo-ovl" aria-hidden="true"><\/g>/);
});

test("a state district map reserves its stage while the districts load", () => { const html = renderToStaticMarkup(React.createElement(FederalMap, { state: { code: "OH", name: "Ohio", href: "/states/oh", covered: false }, back: () => {} })); assert.match(html, /class="min-w-0"><div class="[^"]*w-full \[aspect-ratio:4_\/_3\]" aria-hidden="true"/); assert.match(html, /Loading districts/); });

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

test("FederalMap offers a working retry after a failed load", (t) => {
  const updates: unknown[] = [];
  const values = [null, "", 0];
  t.mock.method(React, "useRef", () => ({ current: null }));
  t.mock.method(React, "useEffect", () => {});
  t.mock.method(React, "useState", () => [values.shift(), (value: unknown) => { updates.push(typeof value === "function" ? value(0) : value); }]);
  const tree = FederalMap({ state: { code: "OH", name: "Ohio", href: "/states/oh", covered: false }, back: () => {} });
  function clickRetry(node: React.ReactNode): boolean { return React.Children.toArray(node).some((child) => { if (!React.isValidElement<{ children?: React.ReactNode; onClick?: () => void }>(child)) return false; if (child.type === Button && child.props.children === "Try again") { child.props.onClick?.(); return true; } return clickRetry(child.props.children); }); }
  assert.ok(clickRetry(tree));
  assert.deepEqual(updates, [undefined, 1]);
});
