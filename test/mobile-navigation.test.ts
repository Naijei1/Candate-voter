import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { currentTab, keyboardOpen, MOBILE_TABS, raisesKeyboard } from "../src/components/layout/MobileNavigation";

test("phone navigation goes directly to Home and four existing section pages", () => {
  assert.deepEqual(MOBILE_TABS.map(({ href }) => href), ["/", "/states", "/ask", "/news", "/finance"]);
  for (const tab of MOBILE_TABS) { const page = tab.href.startsWith("/states/") ? "src/app/states/[state]/page.tsx" : join("src/app", tab.href, "page.tsx"); assert.ok(existsSync(page), tab.href); assert.doesNotMatch(tab.label, /about|national|congress|local|watchlist/i); assert.equal(currentTab(tab.href, tab), "page"); }
});

test("detail pages keep the relevant tab marked without marking Home", () => {
  for (const [path, expected] of [ ["/ballot", "map"], ["/states/ky/counties/fayette", "map"], ["/ask?q=x", undefined], ["/news/feed", "news"], ["/finance/committees/C1", "money"], ["/races/2026-senate-KY", undefined] ] as const) { assert.deepEqual(MOBILE_TABS.filter((tab) => currentTab(path, tab)).map(({ id }) => id), expected ? [expected] : [], path); }
  assert.equal(currentTab("/finance-example", MOBILE_TABS[4]), undefined);
});

test("tab names match the page titles they open", () => { assert.deepEqual(MOBILE_TABS.map(({ label }) => label), ["Home", "Map", "AI Tool", "News", "Finances"]); });

test("the tab bar hides while the on-screen keyboard is open", () => {
  assert.equal(keyboardOpen({ focusedField: true, layoutHeight: 844, visualHeight: 844 }), true);
  assert.equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: 500 }), true);
  assert.equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: 800 }), false);
  assert.equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: null }), false);
  const field = (tag: string, type?: string) => Object.assign(new EventTarget(), { matches: (selector: string) => selector.split(",").some((part) => part.trim().split("[")[0] === tag), getAttribute: () => type ?? null });
  assert.equal(raisesKeyboard(field("input")), true);
  assert.equal(raisesKeyboard(field("input", "tel")), true);
  assert.equal(raisesKeyboard(field("input", "checkbox")), false);
  assert.equal(raisesKeyboard(field("textarea")), true);
  assert.equal(raisesKeyboard(field("button")), false);
  assert.equal(raisesKeyboard(null), false);
});
