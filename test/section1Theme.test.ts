import test from "node:test";
import { deepEqual, equal, match, doesNotMatch, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { quickJumps } from "../src/lib/search/jumps";
import { isSearchShortcut } from "../src/lib/search/shortcut";

const source = (file: string) => readFileSync("src/" + file, "utf8");
const theme = source("app/theme.css");
const css = source("app/globals.css");

test("theme tokens live in theme.css with obsidian surfaces and crimson aliases", () => {
  match(css, /^@import "\.\/theme\.css";/);
  match(css, /@theme inline/);
  doesNotMatch(css, /:root\{/);
  for (const token of [
    "--obsidian:#0B0C0F",
    "--band:#0F1014",
    "--card:#13151B",
    "--pop:#161820",
    "--ctl:#1B1E26",
    "--ctl-h:#232732",
    "--sel:#2A2E3A",
    "--ink:#F7F8FA",
    "--ink-2:#A1A8B8",
    "--ink-3:#8B93A5",
    "--ink-4:#6E7687",
    "--red:#C93B3F",
    "--red-h:#D23F44",
    "--red-2:#DC4448",
    "--red-hi:#F07175",
    "--red-ink:#FF8F93",
    "--blue:#5B82D6",
    "--blue-2:#8FAEEB",
    "--bg:var(--obsidian)",
    "--accent:var(--red)",
    "--cta:var(--red)",
    "--cta-h:var(--red-h)",
    "--focus:var(--red-hi)",
    "--link:var(--blue-2)",
    "--ice:var(--blue-2)",
    "--peri:var(--red-hi)",
    "--map-1:#1F2A42",
    "--map-h:var(--blue)",
    "--t-pane:220ms",
  ])
    match(theme, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  match(css, /\.ui-chip:is\(\[aria-current\],\[aria-pressed=true\]\),\.ui-tab\[aria-selected=true\],\.ui-menu-item\[aria-current\]\{background:var\(--sel\)/);
  match(css, /body \.face\{[^}]*background:var\(--ctl\)/);
  match(css, /\.al-h \.ic\{color:var\(--accent-ink\)\}/);
  match(css, /\.dr-link\[aria-current\] \.ic\{color:var\(--accent-ink\)\}/);
  match(css, /\.tabbar a\[aria-current\]\{color:var\(--ink\);box-shadow:inset 0 2px var\(--red-hi\)\}/);
  match(css, /\.brand-mark\{[^}]*background:var\(--bg\)[^}]*border:[^}]*var\(--red-2\)/);
});

test("desktop search is a centered command palette that cannot cover the nav", () => {
  const header = source("components/search/HeaderSearch.tsx");
  match(header, /<Sheet open side="center" title="Search" className="hs-palette"/);
  match(source("components/ui.tsx"), /side\?: "right" \| "top" \| "center"/);
  match(source("components/ui.tsx"), /className\?: string/);
  match(css, /\.ui-sheet\[data-side=center\]\{margin:auto;inset:0;width:min\(640px,calc\(100vw - 32px\)\)/);
  match(css, /@media\(max-width:760px\)\{\.ui-sheet\[data-side=center\]\{margin:0;inset:0 0 auto;/);
  doesNotMatch(header, /hs-pop|matchMedia\("\(max-width:760px\)"\)/);
  doesNotMatch(css, /\.hs-pill\{visibility:hidden\}/);
  match(header, /id="hs-q"/);
  match(header, /onNavigate=\{close\}/);
});

test("useSearchHotkeys owns slash and command K and reports the Mac hint", () => {
  const hook = source("components/search/useSearchHotkeys.ts");
  match(hook, /export function useSearchHotkeys/);
  match(hook, /isSearchShortcut\(event\)/);
  match(hook, /setMac\(\/Mac\/\.test\(navigator\.platform\)\)/);
  match(hook, /return mac/);
  match(source("components/search/HeaderSearch.tsx"), /useSearchHotkeys\(\(\) => show\(\)\)/);
  equal(isSearchShortcut({ key: "/", metaKey: false, ctrlKey: false, target: null }), true);
  equal(isSearchShortcut({ key: "k", metaKey: true, ctrlKey: false, target: null }), true);
  equal(isSearchShortcut({ key: "k", metaKey: false, ctrlKey: true, target: null }), true);
  ok(hook.split("\n").length <= 35);
});

test("quick jumps and search copy lead with candidates offices and races", () => {
  const jumps = quickJumps();
  equal(jumps[0].t, "Candidates");
  equal(jumps[0].h, "/candidates");
  equal(jumps[1].h, "/officeholders");
  ok(jumps.some((jump) => jump.h === "/compare"));
  ok(jumps.some((jump) => jump.t === "Races in all 50 states" && jump.h === "/states"));
  deepEqual(new Set(jumps.map((jump) => jump.t)).size, jumps.length);
  match(source("components/search/HeaderSearch.tsx"), /Search candidates, offices, races/);
  match(source("components/search/SearchBox.tsx"), /placeholder="Candidate, office or race"/);
  match(source("components/search/SearchBox.tsx"), /label="Search candidates, offices and races"/);
  match(source("components/layout.tsx"), /Members of Congress, FEC filings and local offices in all 50 states/);
  match(source("components/browser.tsx"), /Search candidates, offices, races/);
  doesNotMatch(source("components/search/SearchBox.tsx"), /Name, district or state|stance/);
  doesNotMatch(source("components/search/HeaderSearch.tsx"), /stances/);
});

test("search palette keeps its input fixed and scrolls only the results list", () => {
  match(css, /\.ui-sheet\[open\]:is\(\[data-side=top\],\[data-side=center\]\)\{display:flex;flex-direction:column;overflow:hidden\}/);
  match(css, /\.ui-sheet:is\(\[data-side=top\],\[data-side=center\]\) \.ui-sheet-b\{display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden\}/);
  match(css, /\.ui-sheet:is\(\[data-side=top\],\[data-side=center\]\) \.sb\{display:flex;flex-direction:column;flex:1;min-height:0\}/);
  match(css, /\.ui-sheet:is\(\[data-side=top\],\[data-side=center\]\) \.sb-list\{flex:1;min-height:0;overflow:auto\}/);
  match(css, /\.ui-sheet:is\(\[data-side=top\],\[data-side=center\]\) \.sb-all\{bottom:-4px/);
});
