import { doesNotMatch, equal, match, ok } from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const source = (file: string) => readFileSync("src/" + file, "utf8");
const css = source("app/globals.css");
const home = source("components/tv/home/HomeView.tsx");
const page = source("app/page.tsx");
const belt = source("components/tv/home/NewsBelt.tsx");
const cmp = source("components/tv/client/home/ComparePreview.tsx");
const menu = source("components/select-menu.tsx");
const map = source("components/tv/client/home/ElectionMap.tsx");
const self = readFileSync("test/home-section2-followup.test.ts", "utf8");
const newsStart = home.indexOf("export function HomeNews");
const news = home.slice(newsStart, home.indexOf("export function", newsStart + 1));
const motionStart = map.indexOf("export function MotionGroup");
const motion = map.slice(motionStart, map.indexOf("export function", motionStart + 1));

function reduced(file: string) {
  const parts: string[] = [];
  for (const hit of file.matchAll(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{/g)) {
    let depth = 1;
    let index = hit.index + hit[0].length;
    const start = index;
    while (index < file.length && depth) {
      if (file[index] === "{") depth += 1;
      else if (file[index] === "}") depth -= 1;
      index += 1;
    }
    parts.push(file.slice(start, index - 1));
  }
  return parts.join("");
}

const blockComment = new RegExp("/" + "\\*");
const jsxComment = new RegExp("\\{" + "/\\*");
const lintOff = new RegExp("eslint" + "-disable");
const typeOff = new RegExp("@ts" + "-ignore");
const lineComment = new RegExp("(^|[^:])//\\s", "m");
const radial = new RegExp("radial" + "-gradient");
const gold = new RegExp("go" + "ld|#d4af37|#ffd700|#c9a227", "i");

test("ready hero video is fully opaque", () => {
  match(css, /\.hero-film\[data-ready\] video\{opacity:1\}/);
  doesNotMatch(css, /\[data-ready\] video\{opacity:\.72\}/);
});

test("hero video still fades from zero", () => {
  match(css, /\.hero-film video\{opacity:0;transition:opacity 600ms\}/);
});

test("poster crossfade intact", () => {
  match(css, /\.hero-poster\{opacity:\.72;transition:opacity 600ms\}/);
  match(css, /\.hero-film\[data-ready\] \.hero-poster\{opacity:0\}/);
});

test("reduced motion hides hero video, keeps poster", () => {
  const block = reduced(css);
  ok(block.includes(".hero-film video { display: none; }"));
  ok(block.includes("[data-ready] .hero-poster{opacity:.72}"));
});

test("hero scrim stays linear and neutral", () => {
  const before = css.match(/\.hero::before\{[^}]*\}/)?.[0] ?? "";
  match(before, /linear-gradient\(180deg,rgba\(11,12,15/);
  doesNotMatch(before, radial);
  doesNotMatch(before, /--blue/);
});

test("hero fix is CSS-only", () => {
  match(map, /onCanPlay=\{\(\) => setReady\(true\)\}/);
  match(map, /data-ready=\{\(load && ready\) \|\| undefined\}/);
  match(map, /zoom\(postal,district,\{ focusPanel: false \}\)/);
});

test("news uses real feed and motion group", () => {
  match(news, /Choose a state to see its news sites/);
  match(news, /Choose a state on the map/);
  match(news, /\/news#state-pick-news/);
  match(belt, /dir/);
  match(source("components/tv/home/HomeMoney.tsx"), /<MotionGroup/);
});

test("news belts loop with an inert hidden copy", () => {
  match(belt, /aria-hidden=\{copy \|\| undefined\}/);
  match(belt, /inert=\{copy \|\| undefined\}/);
  match(belt, /--n/);
  match(belt, /role="region"/);
  match(belt, /tabIndex=\{0\}/);
});

test("news cards render only feed fields", () => {
  match(belt, /item\.title/);
  match(belt, /item\.url/);
  match(belt, /item\.source/);
  match(belt, /dayLabel\(item\.date\)/);
  doesNotMatch(belt, /https?:/);
  doesNotMatch(news + belt, />\s*[A-Z][a-z]+ [a-z]+ [a-z]+[^<{]*<\/span>/);
});

test("no pause control anywhere in news or motion", () => {
  doesNotMatch(news + belt + motion, /<button|motion-b|Pause|Play /);
});

test("news belts are slow and bidirectional", () => {
  match(css, /\.belt\.r \.belt-track\{animation-name:belt-r\}/);
  match(css, /\.nb \.belt-track\{animation-duration:calc\(var\(--n\) \* 14s\)\}/);
  match(css, /\.motion:hover \.belt-track/);
});

test("reduced motion stops news belts", () => {
  const block = reduced(css);
  ok(block.includes(".belt-set[aria-hidden=true]{display:none}"));
  ok(block.includes(".nb .belt{mask-image:none;overflow-x:auto}"));
  ok(block.includes("animation:none!important"));
});

test("news keeps section rhythm and empty state", () => {
  match(news, /id="news" className="home-sec bg-band"/);
  match(news, /id="h-news"/);
  match(news, /All headlines/);
  match(news, /Choose a state to see its news sites/);
});

test("homepage order unchanged", () => {
  match(page, /<HomeHero \/><HomeMap \/><HomeRaces \/><HomeCompare \/><HomeAsk \/><HomeMoney \/><HomeNews \/><HomeAffects \/>/);
});

test("home uses one race picker, the zoom map, and map buttons", () => {
  match(home, /id="state-pick-home-races"/);
  match(home, /to=\{\["senate", "races"\]\}/);
  match(home, /href="\/compare#state-pick-compare"/);
  match(home, /href="\/news#state-pick-news"/);
  equal((home.match(/<StateMap/g) ?? []).length, 1);
  doesNotMatch(home, /StatePick|StateDirectory|SenateRaces/);
});

test("compare aligns statements under candidates", () => {
  match(cmp, /cmp-head/);
  match(cmp, /cmp-row/);
  match(cmp, /cmp-issue/);
  match(cmp, /<Face person=\{a\} \/><Face person=\{b\} \/>/);
  match(css, /\.cmp-head,\.cmp-row\{[^}]*grid-template-columns:minmax\(10rem,\.7fr\) 1fr 1fr/);
  match(css, /\.cmp-row\+\.cmp-row\{border-top:1px solid var\(--line\)\}/);
});

test("compare data comes from race stances", () => {
  match(cmp, /race\.stances\[a\.id\]/);
  match(cmp, /side\.source\.url/);
  doesNotMatch(cmp, /https?:/);
});

test("compare uses the new dropdown", () => {
  equal(cmp.match(/<SelectMenu/g)?.length, 3);
  doesNotMatch(cmp, /FilterSelect/);
  match(cmp, /p\.partyTag/);
});

test("select menu is an accessible combobox", () => {
  ok(menu.startsWith('"use client"'));
  for (const token of ['role="combobox"', 'aria-haspopup="listbox"', "aria-expanded", "aria-controls", "aria-activedescendant", 'role="listbox"', 'role="option"', "aria-selected", "aria-disabled"]) match(menu, new RegExp(token));
});

test("select menu keyboard and dismissal", () => {
  for (const token of ["moveIndex(", "typeahead(", "isOutside(", '"Escape"', '"Tab"', '"Enter"', '"pointerdown"']) match(menu, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("select menu styling tokens", () => {
  const list = css.match(/\.sm-list\{[^}]*\}/)?.[0] ?? "";
  ok(list.includes("var(--pop)") && list.includes("var(--line-2)") && list.includes("var(--pop-sh)"));
  ok((css.match(/\.sm-opt\{[^}]*\}/)?.[0] ?? "").includes("min-height:44px"));
  ok((css.match(/\.sm-opt\[data-active\]\{[^}]*\}/)?.[0] ?? "").includes("var(--accent-ink)"));
});

test("no ui directory shadowing", () => {
  ok(!existsSync("src/components/ui"));
});

test("no blobs or gold in changed files", () => {
  for (const file of [css, belt, cmp, menu]) {
    doesNotMatch(file, radial);
    doesNotMatch(file, gold);
  }
});

test("changed files and this test contain no comments", () => {
  for (const file of [css, home, belt, cmp, menu, self]) {
    doesNotMatch(file, blockComment);
    doesNotMatch(file, jsxComment);
    doesNotMatch(file, lintOff);
    doesNotMatch(file, typeOff);
    doesNotMatch(file, lineComment);
  }
});
