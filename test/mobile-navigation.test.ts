import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { currentTab, keyboardOpen, MOBILE_TABS, raisesKeyboard } from "../src/components/site/MobileNavigation";

test("phone navigation goes directly to Home and four existing section pages", () => {
  // v15: Home plus Election Map, AI Tool, News and Finances. The other sections sit in the menu.
  assert.deepEqual(MOBILE_TABS.map(({ href }) => href), ["/", "/states/ky", "/ask", "/news", "/finance"]);
  for (const tab of MOBILE_TABS) {
    const page = tab.href.startsWith("/states/") ? "src/app/states/[state]/page.tsx" : join("src/app", tab.href, "page.tsx");
    assert.ok(existsSync(page), tab.href);
    assert.doesNotMatch(tab.label, /about|national|congress|local|watchlist/i);
    assert.equal(currentTab(tab.href, tab), "page");
  }
});

test("detail pages keep the relevant tab marked without marking Home", () => {
  for (const [path, expected] of [
    ["/ballot", "map"],
    ["/states/ky/counties/fayette", "map"],
    ["/ask?q=x", undefined],
    ["/news/feed", "news"],
    ["/finance/committees/C1", "money"],
    ["/races/2026-senate-KY", undefined],
  ] as const) {
    assert.deepEqual(MOBILE_TABS.filter((tab) => currentTab(path, tab)).map(({ id }) => id), expected ? [expected] : [], path);
  }
  assert.equal(currentTab("/finance-example", MOBILE_TABS[4]), undefined);
});

test("ZIP entry uses the existing lookup and mockup election claims stay out of source", () => {
  // v15: ZIP entry is back on Home and Affects Me. It calls the existing ZIP lookup through a server action
  // and never guesses a district on its own.
  const locate = readFileSync("src/components/tv/client/home/Locate.tsx", "utf8");
  assert.match(locate, /findRacesByZip/);
  assert.match(locate, /zipLookupErrorCopy/);
  assert.doesNotMatch(locate, /zip-districts/);
  for (const path of readdirSync("src", { recursive: true, encoding: "utf8" })) {
    if (!/\.(tsx?|css|json)$/.test(path)) continue;
    const source = readFileSync(join("src", path), "utf8");
    assert.doesNotMatch(source, /R\s*\+23\.1|Trump last won|Trump margin|63rd governor|seeking a second term/i, path);
  }
});

test("tab names match the page titles they open", () => {
  // v15: one set of names from src/lib/tv/nav.ts. Each section page is titled with its full section name.
  assert.deepEqual(MOBILE_TABS.map(({ label }) => label), ["Home", "Map", "AI Tool", "News", "Money"]);
  assert.match(readFileSync("src/app/ask/page.tsx", "utf8"), />AI Tool<\/h1>/);
  assert.match(readFileSync("src/app/news/page.tsx", "utf8"), />News<\/h1>/);
  assert.match(readFileSync("src/app/finance/page.tsx", "utf8"), />Finances<\/h1>/);
  assert.match(readFileSync("src/app/races/page.tsx", "utf8"), />Races to Watch<\/h1>/);
  assert.match(readFileSync("src/app/compare/page.tsx", "utf8"), />Compare<\/h1>/);
  assert.match(readFileSync("src/app/videos/page.tsx", "utf8"), />Podcast &amp; Videos<\/h1>/);
});

test("the tab bar hides while the on-screen keyboard is open", () => {
  assert.equal(keyboardOpen({ focusedField: true, layoutHeight: 844, visualHeight: 844 }), true);
  assert.equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: 500 }), true);
  assert.equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: 800 }), false);
  assert.equal(keyboardOpen({ focusedField: false, layoutHeight: 844, visualHeight: null }), false);
  const field = (tag: string, type?: string) => Object.assign(new EventTarget(), {
    matches: (selector: string) => selector.split(",").some((part) => part.trim().split("[")[0] === tag),
    getAttribute: () => type ?? null,
  });
  assert.equal(raisesKeyboard(field("input")), true);
  assert.equal(raisesKeyboard(field("input", "tel")), true);
  assert.equal(raisesKeyboard(field("input", "checkbox")), false);
  assert.equal(raisesKeyboard(field("textarea")), true);
  assert.equal(raisesKeyboard(field("button")), false);
  assert.equal(raisesKeyboard(null), false);
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /html\[data-keyboard="open"\] \.tabbar \{ display: none; \}/);
});

function phoneBlock(): string {
  const css = readFileSync("src/app/globals.css", "utf8");
  const start = css.indexOf("@media (max-width: 760px) {\n  :root { --hh: 61px; }");
  assert.ok(start > 0);
  return css.slice(start);
}

test("the film stays full-screen on phones with the light shade", () => {
  const phone = phoneBlock();
  assert.match(phone, /\.hero \{ min-height: calc\(100svh - var\(--hh\)\);/);
  assert.equal(/\.hero-shade \{/.test(phone), false, "no darker phone-only shade");
});

test("Back/Next and page action bars stay pinned above the tab bar", () => {
  // v12 has no Back/Next guide bar; the fixed tab bar keeps page content and the film clear of it.
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /\.tabbar \{ display: grid; grid-template-columns: repeat\(5, 1fr\); position: fixed;/);
  assert.match(phoneBlock(), /\.hero \.hero-g \{ padding-block: 40px calc\(var\(--tb\) \+ 40px\); \}/);
  assert.match(css, /main \{ padding-bottom: var\(--tb\); \}/);
  assert.match(css, /\.toast \{ bottom: calc\(88px \+ env\(safe-area-inset-bottom\)\); \}/);
});

test("race cards keep the photo credit inside the card", () => {
  const race = readFileSync("src/app/races/[raceId]/page.tsx", "utf8");
  assert.match(readFileSync("src/lib/site/candidate-cards.ts", "utf8"), /credit: photoAttribution\(photo\)/);
  assert.match(readFileSync("src/components/site/CandidateCard.tsx", "utf8"), /className="cand-credit"/);
  assert.equal(/<p className="hint">\{photo\.credit\}<\/p>/.test(race), false);
  assert.match(readFileSync("src/components/site/PersonFace.tsx", "utf8"), /person-face-credit/);
});
