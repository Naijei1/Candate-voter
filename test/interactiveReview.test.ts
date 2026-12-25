import test from "node:test";
import { deepEqual, equal, match, doesNotMatch } from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { SearchBox } from "../src/components/search/SearchBox";
import { SearchResults } from "../src/components/search/SearchResults";
import { keyIntent, useSearchBox } from "../src/components/search/useSearchBox";
import { optionsFor } from "../src/lib/search/client";
import { zoomReducer } from "../src/lib/map/zoomState";
import { skipHeadingReveal } from "../src/components/map/ZoomMap";

Object.assign(globalThis, { React });
const source = (file: string) => readFileSync("src/" + file, "utf8");
const css = source("app/globals.css");
const map = source("components/map/ZoomMap.tsx");

test("zoom focuses and reveals the heading without a control ring", () => {
  match(css, /\.zm h2\[tabindex="-1"\]:focus\{outline:none;box-shadow:none\}/);
  match(map, /heading\?\.focus.*\s+heading\?\.scrollIntoView\(\{ block: "nearest" \}\)/);
});

test("keyboard map picks keep focus in place while pointer picks reveal the heading", () => {
  const node = (focusVisible: boolean, onMap: boolean) => ({
    matches: (selector: string) => selector === ":focus-visible" && focusVisible,
    closest: (selector: string) => selector === "[data-geo]" && onMap ? {} : null,
  });
  equal(skipHeadingReveal(node(true, true)), true);
  equal(skipHeadingReveal(node(false, true)), false);
  equal(skipHeadingReveal(node(true, false)), false);
  equal(skipHeadingReveal(null), false);
  match(map, /if \(skipHeadingReveal\(document\.activeElement\)\) return;/);
  match(map, /getElementById\(id \+ "-heading"\)\?\.scrollIntoView\(\{ block: "nearest" \}\)/);
});

test("ZIP matches opt out of panel focus", () => {
  match(source("components/tv/client/home/ElectionMap.tsx"), /zoom\(postal,district,\{ focusPanel: false \}\)/);
  match(map, /restore.current = focusPanel \? code : null/);
});

test("reduced motion disables pane and district animations and map and tab transitions", () => {
  match(css, /prefers-reduced-motion:reduce\)\{\s*\.pane-in,\.sb-list:not\(\[hidden\]\),\.zm-stage \[data-layer=districts\]\{animation:none\}\s*\.ui-tabs-bar,\.zm-stage>div,\.zm-base \[data-layer=base\]>g\{transition:none\}/);
});

test("page Escape closes suggestions and keeps focus", () => {
  equal(keyIntent("Escape", 0, true, "page"), "close");
  equal(keyIntent("Escape", -1, false, "page"), "native");
});

function searchModel() {
  let model!: ReturnType<typeof useSearchBox>;
  function Probe() {
    model = useSearchBox({ id: "s-q", mode: "page", initialQuery: "ky" });
    return null;
  }
  html(h(Probe));
  return model;
}

test("listbox groups carry their own accessible names", () => {
  const rows = [{ g: "Races" as const, t: "Races", h: "/races", s: "" }];
  const box = { ...searchModel(), expanded: true, rows, options: optionsFor(rows, "ky") };
  const markup = html(h(SearchResults, { id: "s-q", box }));
  match(markup, /role="group" aria-label="Races"/);
  match(markup, /class="sr-group-label" aria-hidden="true"/);
});

test("search landmarks have distinct names", () => {
  match(html(h(SearchBox, { id: "s-q", mode: "page" })), /role="search" aria-label="Search results"/);
  match(html(h(SearchBox, { id: "header", mode: "header" })), /role="search" aria-label="Search candidates, offices and races"/);
});

test("submit without an app router uses browser navigation", () => {
  const urls: string[] = [];
  Object.assign(globalThis, { location: { assign: (url: string) => urls.push(url) } });
  try {
    searchModel().select();
    deepEqual(urls, ["/search?q=ky"]);
  } finally {
    Reflect.deleteProperty(globalThis, "location");
  }
});

test("news list identity does not depend on typed text", () => {
  doesNotMatch(source("components/tv/client/NewsFeed.tsx"), /<ul key=\{[^}]*query/);
});

test("county heading uses the configured state", () => {
  match(source("app/search/Search.tsx"), /id="state-pick-search"/);
  match(source("app/search/Search.tsx"), /to=\{\["state", "senate"\]\}/);
  equal((source("app/search/Search.tsx").match(/<StateMap/g) ?? []).length, 1);
  match(source("app/search/Search.tsx"), /Try a last name, a state, or a district like NY-25/);
});

test("zoom and district selection reject invalid seats", () => {
  for (const [code, valid, invalid] of [["KY", "06", "KY-99"], ["KY", "01", "00"], ["AK", "00", "01"]]) {
    const zoom = (district: string) => zoomReducer({ phase: "us" }, { type: "ZOOM", code, district, reduced: true });
    const empty = { phase: "state", code, district: null };
    deepEqual(zoom(invalid), empty);
    deepEqual(zoom(valid), { ...empty, district: code + "-" + valid });
    deepEqual(zoomReducer(zoom(valid), { type: "PICK_DISTRICT", id: invalid }), empty);
  }
});
