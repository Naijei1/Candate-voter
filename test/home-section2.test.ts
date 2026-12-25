import { doesNotMatch, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (file: string) => readFileSync("src/" + file, "utf8");
const css = source("app/globals.css");
const theme = source("app/theme.css");
const home = source("components/tv/home/HomeView.tsx");
const page = source("app/page.tsx");
const money = source("components/tv/home/HomeMoney.tsx");
const map = source("components/tv/client/home/ElectionMap.tsx");
const watchStart = home.indexOf("export function WatchCardView");
const watch = home.slice(watchStart, home.indexOf("export function", watchStart + 1));
const changed = [css, home, page, money];

test("hero poster fades out once the film is ready", () => {
  match(css, /\.hero-film\[data-ready\] \.hero-poster\{opacity:0\}/);
  match(css, /\.hero-poster\{opacity:\.72;transition:opacity 600ms\}/);
});

test("reduced motion keeps the hero poster visible", () => {
  const videoAt = css.indexOf(".hero-film video { display: none; }");
  ok(videoAt >= 0);
  const mediaAt = css.lastIndexOf("@media (prefers-reduced-motion: reduce)", videoAt);
  const nextMedia = css.indexOf("@media", videoAt);
  const block = css.slice(mediaAt, nextMedia === -1 ? undefined : nextMedia);
  match(block, /\.hero-film video \{ display: none; \}/);
  match(block, /\.hero-film\[data-ready\] \.hero-poster\{opacity:\.72\}/);
});

test("hero video still fades in when ready", () => {
  match(css, /\.hero-film video\{opacity:0;transition:opacity 600ms\}/);
  match(css, /\.hero-film\[data-ready\] video\{opacity:1\}/);
});

test("theme and globals have no color blobs or gold", () => {
  for (const file of [theme, css]) {
    doesNotMatch(file, /radial-gradient/);
    doesNotMatch(file, /gold|#d4af37|#ffd700|#c9a227/i);
  }
});

test("card hover and clock phase drop the blue tint", () => {
  const hover = css.match(/\.card:hover[^{]*\{[^}]*\}/)?.[0] ?? "";
  ok(hover);
  doesNotMatch(hover, /--blue-a/);
  const clock = css.match(/\.clock-phase\{[^}]*\}/)?.[0] ?? "";
  ok(clock);
  doesNotMatch(clock, /rgba\(17,22,34/);
  doesNotMatch(clock, /var\(--ice\)/);
});

test("eyebrows use the crimson accent ink", () => {
  match(css, /\.eyebrow\{color:var\(--accent-ink\)\}/);
});

test("homepage sections run map then races then ask", () => {
  const mapAt = page.indexOf("<HomeMap");
  const racesAt = page.indexOf("<HomeRaces");
  const askAt = page.indexOf("<HomeAsk");
  ok(mapAt >= 0 && racesAt > mapAt && askAt > racesAt);
  match(home, /AskStarters/);
  match(home, /id="ask"/);
  match(home, /Open the AI Tool/);
  doesNotMatch(home, /AskChat/);
});

test("map anchors and zoom wiring stay intact", () => {
  match(home, /id="start-here"/);
  match(home, /id="map"/);
  match(home, /<ElectionMap/);
  match(home, /zipRaceIndex\(state\)/);
  match(map, /zoom\(postal,district,\{ focusPanel: false \}\)/);
  match(map, /"vote:zip"/);
});

test("watch cards only render real card and person fields", () => {
  match(watch, /card\./);
  match(watch, /person\./);
  doesNotMatch(watch, /\/>\s*\d/);
});

test("changed files contain no comments", () => {
  for (const file of changed) {
    doesNotMatch(file, /\/\*/);
    doesNotMatch(file, /\{\/\*/);
    doesNotMatch(file, /eslint-disable/);
    doesNotMatch(file, /@ts-ignore/);
    doesNotMatch(file, /(^|[^:])\/\/\s/m);
  }
});
