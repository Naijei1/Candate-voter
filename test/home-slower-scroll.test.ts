import { doesNotMatch, match } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const css = readFileSync("src/app/globals.css", "utf8");

test("homepage belts run at the slower durations", () => {
  match(css, /\.belt-track\{animation:belt-l calc\(var\(--n\) \* 12s\) linear infinite\}/);
  match(css, /\.nb \.belt-track\{animation-duration:calc\(var\(--n\) \* 14s\)\}/);
});

test("homepage sections gain vertical padding after the hero", () => {
  match(css, /\.hero~\.home-sec\{padding-block:clamp\(56px,8vw,104px\)\}/);
  match(css, /@media\(max-width:760px\)\{\.hero~\.home-sec\{padding-block:52px\}\}/);
});

test("source leaves native scrolling alone", () => {
  for (const file of readdirSync("src", { recursive: true, encoding: "utf8" })) {
    if (!/\.(tsx?|css)$/.test(file)) continue;
    const text = readFileSync(join("src", file), "utf8");
    doesNotMatch(text, /onWheel/);
    doesNotMatch(text, /addEventListener\("wheel"/);
    doesNotMatch(text, /scroll-behavior:smooth/);
  }
});
