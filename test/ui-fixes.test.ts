import { doesNotMatch, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (file: string) => readFileSync("src/" + file, "utf8");
const css = source("app/globals.css");
const race = source("components/tv/RaceCard.tsx");
const home = source("components/tv/home/HomeView.tsx");
const motion = source("components/tv/client/home/ElectionMap.tsx");

test("hover underlines are reserved for inline links", () => {
  const rules = css.match(/main a[^{}]*:hover\{[^}]*text-decoration:underline/g);
  ok(rules?.length);
  for (const rule of rules) match(rule, /:not\([^)]*\[data-block\][^)]*\.card/);
  match(race, /RaceRow[^\n]*<Link data-block/);
  match(source("components/layout.tsx"), /entity-title.*<Link data-block/);
  match(source("components/map/PanelParts.tsx"), /<NavigationLink data-block .*href=\{person.href\}/);
  match(source("components/tv/client/NewsFeed.tsx"), /story .*text-lg font-semibold/);
  doesNotMatch(source("components/tv/client/NewsFeed.tsx"), /ExtLink/);
});

test("candidate cards fill stretched list items and center the trailing chevron", () => {
  match(race, /<li className="flex">\s*<Link data-block className="card cand"/);
  match(race, /md:grid-cols-2.*Candidates for/);
  match(css, /\.cand\{display:flex;flex:1;align-items:center/);
  match(css, /\.cand>\.ic\{margin-left:auto/);
  match(race, /<Icon name="right" size="sm" \/>\s*<\/Link>\s*<\/li>/);
});

test("hero fills the viewport below the header with a single line title", () => {
  match(css, /\.hero\{[^}]*min-height:calc\(100svh - var\(--hdr-h\)\)/);
  match(css, /\.display-hero\{[^}]*white-space:nowrap/);
  match(home, /preload\(heroPoster, .*fetchPriority: "high"/);
  match(home, /<h1 className="display-hero" translate="no">THE VOTE<\/h1>/);
});

test("clock digits stay together in four cells and two columns on small phones", () => {
  match(css, /\.clock-cell b\{[^}]*white-space:nowrap;overflow-wrap:normal/);
  match(css, /@media\(max-width:400px\)\{\s*\.clock-grid\{grid-template-columns:repeat\(2,/);
  const clock = source("components/tv/client/ElectionClock.tsx");
  match(clock, /\["days", "hours", "minutes", "seconds"\]/);
  match(clock, /<b>\{parts .*parts\[unit\].*<\/b>/);
});

test("film and ticker pause automatically without playback buttons", () => {
  const widgets = motion.slice(motion.indexOf("export function MotionGroup"));
  doesNotMatch(widgets, /<button|Pause |Play |bg-bg\/75/i);
  doesNotMatch(css, /\.motion-b/);
  match(widgets, /data-paused=\{away/);
  match(css, /\.motion:hover .belt-track,.motion:focus-within .belt-track\{animation-play-state:paused/);
  match(source("lib/hooks.ts"), /desktop.matches && !motion.matches && !saveData\(\)/);
});
