import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { restoresStoredPlace } from "../src/lib/place/selection";
import { shouldPlayFilm } from "../src/lib/site/film";

test("a saved place is not written back onto the landing page", () => {
  assert.equal(restoresStoredPlace("/"), false);
  assert.equal(restoresStoredPlace("/ballot"), true);
  assert.equal(restoresStoredPlace("/races/2026-house-KY-03"), true);
  const sync = readFileSync("src/components/site/PlaceSync.tsx", "utf8");
  assert.match(sync, /restoresStoredPlace\(pathname\)/);
});

test("ballot buttons leave the film and open the guide", () => {
  // v15: See My Races opens the saved county (or the county guide); Use My Location finds the district first.
  const yours = readFileSync("src/components/tv/client/Yours.tsx", "utf8");
  const device = readFileSync("src/components/tv/client/device.ts", "utf8");
  const hero = readFileSync("src/components/tv/home/HomeHero.tsx", "utf8");
  assert.match(hero, /<YoursLink /);
  assert.match(hero, /<LocateButton /);
  assert.match(yours, /placeHref\(/);
  assert.match(device, /`\/ballot\?county=\$\{encodeURIComponent\(place\.c\)\}` : "\/ballot"/);
});

test("footer links are white with a light focus ring", () => {
  // v12 footer: light navy links that turn white on hover, and a white focus ring on the dark band.
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /\.ftr ul a, \.ftr \.f-link \{ color: var\(--navy-100\);/);
  assert.match(css, /\.ftr ul a:hover, \.ftr \.f-link:hover \{ text-decoration: underline; color: var\(--text\); \}/);
  assert.match(css, /\.ftr \{[^}]*--focus: #fff;/);
});

test("the film stays paused off screen when the tab returns", () => {
  assert.equal(shouldPlayFilm({ tabHidden: false, heroOnScreen: true }), true);
  assert.equal(shouldPlayFilm({ tabHidden: false, heroOnScreen: false }), false);
  assert.equal(shouldPlayFilm({ tabHidden: true, heroOnScreen: true }), false);
  // v15: the hero film applies the same rule, and also has a visible pause/play button.
  const film = readFileSync("src/components/tv/client/home/HeroFilm.tsx", "utf8");
  assert.match(film, /shouldPlayFilm/);
  assert.match(film, /heroOnScreen/);
  assert.match(film, /Pause film/);
});
