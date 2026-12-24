import test from "node:test";
import { deepEqual, equal, match, doesNotMatch, ok } from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import React, { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { SearchBox } from "../src/components/search/SearchBox";
import { SearchResults } from "../src/components/search/SearchResults";
import { initialActive, keyIntent, nextActive } from "../src/components/search/useSearchBox";
import { quickJumps } from "../src/lib/search/jumps";
import { PRIMARY } from "../src/lib/model";

Object.assign(globalThis, { React });
const source = (file: string) => readFileSync("src/" + file, "utf8");
const css = source("app/globals.css");
const theme = source("app/theme.css");
const touched = ["components/layout.tsx", "components/browser.tsx", "components/auth.tsx", "components/ui.tsx", "components/search/HeaderSearch.tsx", "components/search/SearchBox.tsx", "components/search/SearchResults.tsx", "components/search/useSearchBox.ts", "components/search/useSearchHotkeys.ts", "components/tv/WhereToVote.tsx", "lib/search/jumps.ts", "app/globals.css", "app/theme.css"];

test("shell menus use a chevron icon instead of the text caret glyph", () => {
  for (const file of ["components/browser.tsx", "components/auth.tsx", "components/layout.tsx"]) doesNotMatch(source(file), /▾/);
  match(source("components/browser.tsx"), /More<Chevron \/>/);
  match(source("components/auth.tsx"), /Account<\/span><Chevron \/>/);
  const ui = source("components/ui.tsx");
  match(ui, /export function Chevron\(\)/);
  match(ui, /className="chev" viewBox="0 0 16 16"[^>]*aria-hidden="true" focusable="false"/);
});

test("sticky header becomes scroll aware", () => {
  const browser = source("components/browser.tsx");
  match(browser, /export function ScrollFlag\(\)/);
  match(browser, /addEventListener\("scroll", onScroll, \{ passive: true \}\)/);
  match(browser, /toggleAttribute\("data-scrolled", window\.scrollY > 8\)/);
  match(source("components/layout.tsx"), /<ScrollFlag \/>/);
  match(css, /\.mast\[data-scrolled\]\{/);
});

test("nav indicator animates in and marks the current section", () => {
  match(css, /\.nav-link::after,\.nav-b::after\{/);
  match(css, /\.nav :is\(\[aria-current\],\[data-inview\]\)::after\{opacity:1;transform:scaleX\(1\)\}/);
});

test("header search shows one input by hiding the pill while the field is open", () => {
  const header = source("components/search/HeaderSearch.tsx");
  equal(header.match(/<SearchBox/g)?.length, 1);
  match(header, /<Sheet open side="center" title="Search"/);
  doesNotMatch(header, /hs-pop|data-open=/);
  doesNotMatch(css, /\.hs\[data-open=desktop\]|\.hs-pop/);
  match(header, /aria-keyshortcuts="\/ Control\+K Meta\+K"/);
});

test("header search keeps the lazy loaded index", () => {
  const header = source("components/search/HeaderSearch.tsx");
  match(header, /import \{ loadIndex \} from "@\/lib\/search\/client"/);
  equal(header.match(/loadIndex\(/g)?.length, 1);
  match(header, /const warm = \(\) => \{\s*void loadIndex\(\)/);
  doesNotMatch(header, /search-index\.json/);
});

test("quick jumps only point at real existing pages", () => {
  const jumps = quickJumps();
  ok(jumps.length >= 6);
  const allowed = new Set<string>(PRIMARY.map((item) => item.href));
  for (const jump of jumps) {
    ok(!/\d/.test(jump.t) || jump.t === "Races in all 50 states", jump.t);
    if (!allowed.has(jump.h)) ok(existsSync("src/app" + jump.h + "/page.tsx"), jump.h);
  }
  equal(new Set(jumps.map((jump) => jump.t)).size, jumps.length);
  ok(jumps.some((jump) => jump.t === "Races in all 50 states" && jump.h === "/states"));
  match(source("components/layout.tsx"), /<HeaderSearch jumps=\{quickJumps\(\)\} \/>/);
});

test("header search highlights the top match so Enter opens it", () => {
  equal(initialActive("header", true, "ken"), 0);
  equal(initialActive("page", true, "ken"), -1);
  equal(initialActive("header", false, "ken"), -1);
  equal(initialActive("header", true, ""), -1);
  equal(keyIntent("Enter", initialActive("header", true, "ken"), true, "header"), "select");
});

test("search key logic is unchanged", () => {
  equal(nextActive("ArrowDown", -1, 3), 0);
  equal(nextActive("ArrowDown", 2, 3), 0);
  equal(nextActive("ArrowUp", -1, 3), 2);
  equal(nextActive("ArrowUp", 0, 3), 2);
  equal(nextActive("ArrowDown", 0, 0), -1);
  equal(keyIntent("Escape", 0, true, "header"), "blur");
  equal(keyIntent("Escape", -1, false, "header"), "blur");
  equal(keyIntent("Escape", -1, false, "page"), "native");
  equal(keyIntent("Enter", -1, false, "header"), "submit");
  equal(keyIntent("Tab", 0, true, "header"), "close");
  equal(keyIntent("ArrowUp", 0, true, "header"), "move");
  equal(keyIntent("a", 0, true, "header"), "native");
});

test("search inputs have a labelled clear button", () => {
  const box = source("components/search/SearchBox.tsx");
  match(box, /aria-label="Clear search"/);
  match(box, /type="button"\s*className="sb-clear"/);
  match(css, /\.sb-clear\{/);
});

test("match highlighting is restyled only inside search options", () => {
  match(css, /\.sb-opt mark\{background:none;/);
  match(css, /mark\{color:white;background:var\(--accent\)\}/);
  match(css, /\.sb-opt\{display:block;/);
});

test("the search all row stays visible while results scroll", () => {
  match(css, /\.sb-all\{position:sticky;/);
  match(source("components/search/SearchResults.tsx"), /option\(box\.options\.length - 1, " sb-all"\)/);
});

test("empty header search lists quick jumps and the page search keeps its submit button", () => {
  const jumps = quickJumps();
  const markup = html(h(SearchBox, { id: "hs-q", mode: "header", jumps }));
  doesNotMatch(markup, /Jump to/);
  const idleBox = { expanded: true, idle: true, options: jumps, active: -1, rows: [], query: "", setActive() {}, select() {} } as unknown as Parameters<typeof SearchResults>[0]["box"];
  const idle = html(h(SearchResults, { id: "hs-q", box: idleBox }));
  match(idle, /Jump to/);
  match(idle, /class="sb-hint"/);
  doesNotMatch(idle, /sb-all/);
  equal((idle.match(/role="option"/g) ?? []).length, jumps.length);
  match(source("components/search/SearchBox.tsx"), /box\.query\.trim\(\) \|\| box\.idle/);
  const page = html(h(SearchBox, { id: "s-q", mode: "page", jumps }));
  match(page, /type="submit"/);
  match(page, />Search<\/button>/);
  doesNotMatch(source("app/search/Search.tsx"), /jumps=/);
});

test("menus animate open and closed and respect reduced motion", () => {
  const ui = source("components/ui.tsx");
  match(ui, /export function usePresence\(/);
  match(ui, /prefers-reduced-motion: reduce/);
  match(ui, /data-state=\{presence\.state\} inert=\{!open\}/);
  match(css, /@keyframes menu-in/);
  match(css, /\.ui-menu\[data-state=closed\]\{animation:menu-out/);
  match(css, /@media\(prefers-reduced-motion:reduce\)\{  \*,\*::before,\*::after\{animation:none!important;transition:none!important/);
});

test("mobile search opens as a top sheet sized to its content", () => {
  match(source("components/search/HeaderSearch.tsx"), /<Sheet open side="center" title="Search"/);
  match(source("components/ui.tsx"), /data-side=\{side\}/);
  match(css, /\.ui-sheet\[data-side=top\]\{margin:0;inset:0 0 auto;/);
  match(css, /@media\(max-width:760px\)\{\.ui-sheet\[data-side=center\]\{margin:0;inset:0 0 auto;/);
});

test("drawer is grouped, marks the current page and offers search", () => {
  const browser = source("components/browser.tsx");
  const drawer = browser.slice(browser.indexOf("export function DrawerNav"));
  match(drawer, /usePathname\(\)/);
  match(drawer, /aria-current=/);
  match(drawer, /className="dr-search"/);
  match(drawer, /openHeaderSearch\(\)/);
  const yours = drawer.indexOf("dr-yours\">Your races");
  const more = drawer.indexOf("dr-more\">More");
  ok(yours > 0 && more > yours);
  doesNotMatch(drawer.slice(yours, more), /Sign in|AccountMenu/);
  match(drawer, /className="dr-account"><AccountMenu drawer \/><\/div>/);
  match(drawer, /Races in all 50 states/);
  match(drawer, /href="\/states"/);
  doesNotMatch(drawer, /All Kentucky races/);
  match(source("components/search/HeaderSearch.tsx"), /tv:search/);
});

test("footer has column headings and an unbroken credit line", () => {
  const layout = source("components/layout.tsx");
  match(layout, /className="foot-h">Sections<\/h2>/);
  match(layout, /className="foot-h">Trust &amp; help<\/h2>/);
  match(layout, /<time dateTime=\{dates\.congress\}>/);
  match(layout, /Congress checked/);
  match(layout, /Governors checked/);
  match(layout, /Campaign money through/);
  match(css, /\.credit span\{white-space:nowrap\}/);
});

test("alerts panel is structured and links signed out visitors to sign in", () => {
  const browser = source("components/browser.tsx");
  match(browser, /<h2>Alerts<\/h2>/);
  match(browser, /href=\{signedIn \? "\/account" : "\/sign-in"\}/);
});

test("shell files contain no code comments and no gold", () => {
  for (const file of touched) {
    const text = source(file).replace(/https?:\/\/[^\s"'`)]+/g, "");
    doesNotMatch(text, /\/\/|\/\*|\{\s*\/\*|eslint-disable|@ts-ignore|@ts-expect-error/, file);
  }
  doesNotMatch(css + theme, /gold|#d4af37|#c9a227|#ffd700|#e0b84c/i);
});

test("where to vote stays exported from the layout module", () => {
  doesNotMatch(source("components/layout.tsx"), /WhereToVote/);
  match(source("components/tv/WhereToVote.tsx"), /export function WhereToVote/);
  deepEqual(quickJumps()[0].h, "/candidates");
});

test("closing desktop search restores focus to the pill after it becomes visible", () => {
  const header = source("components/search/HeaderSearch.tsx");
  match(header, /function close\(\) \{\s*setOpen\(false\);\s*requestAnimationFrame\(\(\) => pill\.current\?\.focus\(\)\);/);
  match(header, /onClose=\{close\}/);
});

test("the open search field is never narrower than a usable input and arrow keys reopen quick links", () => {
  match(css, /\.ui-sheet\[data-side=center\]\{margin:auto;inset:0;width:min\(640px,calc\(100vw - 32px\)\)/);
  match(source("components/search/useSearchBox.ts"), /intent === "move" && \(q \? status === "ready" : jumpList\.length > 0\)/);
});

test("drawer marks section matches as location rather than the current page", () => {
  match(source("components/browser.tsx"), /path === href \? "page" : id && current === id && path !== "\/" \? "location" : undefined/);
});
