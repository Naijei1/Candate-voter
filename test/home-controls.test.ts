import assert from "node:assert/strict";
import test from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeHero } from "../src/components/tv/home/HomeHero";
import { HomeMoney } from "../src/components/tv/home/HomeMoney";
Object.assign(globalThis, { React });

test("the hero offers playback before loading video and links official results", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 18) });
  const html = renderToStaticMarkup(createElement(HomeHero));
  assert.match(html, /<button[^>]*>[^]*?Play film<\/button>/);
  assert.doesNotMatch(html, /<video\b/);
  assert.match(html, /See official results/);
});

test("the ticker exposes a pause button and only one accessible list", () => {
  const html = renderToStaticMarkup(createElement(HomeMoney));
  assert.match(html, /Pause money ticker/);
  const region = html.split('aria-label="Campaign money by candidate"')[1];
  assert.ok(region);
  const lists = [...region.matchAll(/<ul([^>]*)>([\s\S]*?)<\/ul>/g)].slice(0, 2);
  assert.equal(lists.length, 2);
  assert.doesNotMatch(lists[0][1], /\s(?:inert|aria-hidden)=/);
  assert.match(lists[1][1], /inert/);
  assert.match(lists[1][1], /aria-hidden="true"/);
  assert.equal(lists[0][2], lists[1][2]);
});
