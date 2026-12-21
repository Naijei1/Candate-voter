import { doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";

const source = (file: string) => readFileSync("src/" + file, "utf8");
const css = source("app/globals.css");
const home = source("components/tv/home/HomeView.tsx");
const heroStart = home.indexOf("export function HomeHero");
const hero = home.slice(heroStart, home.indexOf("export function", heroStart + 1));
const rule = (selector: string) => css.match(new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\{[^}]*\\}"))?.[0] ?? "";

test("hero has no election clock", () => {
  doesNotMatch(hero, /ElectionClock|className="clock/);
  doesNotMatch(home, /import \{ ElectionClock \}/);
});

test("hero scrim has no color gradient blobs", () => {
  const before = rule(".hero::before");
  const after = rule(".hero::after");
  ok(before);
  ok(after);
  for (const block of [before, after]) {
    doesNotMatch(block, /radial-gradient/);
    doesNotMatch(block, /rgba\(60,90,166|rgba\(107,140,224|rgba\(155,182,247|var\(--blue/);
  }
  match(after, /content:none/);
  doesNotMatch(rule(".hero .eyebrow"), /--ice/);
});

test("hero css has no gold", () => {
  const heroCss = [...css.matchAll(/\.hero[^{]*\{[^}]*\}|\.hero-cta\{[^}]*\}|\.hero-film[^{]*\{[^}]*\}|\.hero-poster\{[^}]*\}|\.display-hero\{[^}]*\}/g)].map((entry) => entry[0]).join("");
  doesNotMatch(heroCss, /gold|#d4af37|#c9a/i);
});

test("hero video assets exist", () => {
  for (const file of ["vote-hero.mp4", "vote-hero.webm", "vote-hero-poster.webp", "vote-hero-poster-800.webp", "vote-hero.jpg"]) {
    ok(statSync("public/video/" + file).size > 0, file);
  }
});

test("hero film metadata is six Pexels clips", () => {
  const film = JSON.parse(readFileSync("data/ky-hero-film.json", "utf8")) as Array<{ title: string; license: string; sourceUrl: string }>;
  equal(film.length, 6);
  for (const clip of film) {
    equal(clip.license, "Pexels License");
    match(clip.sourceUrl, /^https:\/\/www\.pexels\.com\/video\//);
    doesNotMatch(clip.title, /19\d{2}/);
  }
});

test("open graph alt names the Capitol", () => {
  const layout = source("app/layout.tsx");
  doesNotMatch(layout, /Voters marking ballots/);
  match(layout, /Capitol/);
});

test("reduced motion still hides the hero film video", () => {
  const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  match(block, /\.hero-film video \{ display: none; \}/);
});
