import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Input } from "../src/components/ui";
Object.assign(globalThis, { React });
const read = (file: string) => readFileSync("src/" + file, "utf8");
test("layout regressions", () => {
  const css = read("app/globals.css");
  const theme = read("app/theme.css");
  const people = read("app/officeholders/Officeholders.tsx");
  assert.match(people, /oh-card flex/);
  assert.doesNotMatch(people, /md:grid-cols-2/);
  assert.doesNotMatch(read("components/tv/home/HomeMoney.tsx"), /font-semibold p-3/);
  assert.doesNotMatch(read("app/search/Search.tsx"), /md:grid-cols-2/);
  assert.match(read("components/GeoExplorer.tsx"), /items-start/);
  for (const rule of [
    /\.belt\{mask-image/,
    /\.compare-fields\{display:grid;grid-template-columns:1fr auto 1fr/,
    /\.compare-fields\{grid-template-columns:1fr\}/,
    /\.soon\{white-space:nowrap/,
  ])
    assert.match(css, rule);
  assert.match(theme, /--red:#C93B3F/);
  assert.match(theme, /--cta:var\(--red\)/);
  assert.match(
    renderToStaticMarkup(React.createElement(Input, { id: "zip", label: "ZIP", leadingIcon: "pin" })),
    /class="ic[^]*<input/,
  );
});
test("source contains no comments", () => {
  for (const file of readdirSync("src", { recursive: true, encoding: "utf8" })) {
    if (/\.(tsx?|css)$/.test(file)) assert.doesNotMatch(read(file), /(^|\s)\/\/(?!\S*:)|\/\*/m, file);
  }
});
test("live search preserves a labelled GET form and a controlled listbox", async () => {
  const { SearchBox } = await import("../src/components/search/SearchBox");
  const markup = renderToStaticMarkup(
    React.createElement(SearchBox, { mode: "page", id: "query", initialQuery: "Kentucky" }),
  );
  assert.match(markup, /action="[^"]*\/search"/);
  assert.match(markup, /method="get"/);
  assert.match(markup, /role="combobox"/);
  assert.match(markup, /aria-controls="query-lb"/);
  assert.match(markup, /id="query-lb" role="listbox"/);
  assert.match(markup, /ui-btn--secondary ui-btn--md/);
  assert.match(markup, /value="Kentucky"/);
});
test("tab indicator is hidden from assistive technology", async () => {
  const { Tabs } = await import("../src/components/ui");
  const markup = renderToStaticMarkup(
    React.createElement(Tabs, { label: "Views", tabs: [{ id: "one", label: "First", panel: "Overview" }] }),
  );
  assert.match(markup, /class="ui-tabs-bar" aria-hidden="true"/);
  assert.match(markup, /class="pane-in" role="tabpanel"/);
});
