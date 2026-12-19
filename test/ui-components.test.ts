import test, { describe } from "node:test";
import assert, { equal, deepEqual, match } from "node:assert/strict";
import React from "react";
import { createElement as h } from "react";
import { renderToStaticMarkup as html, renderToStaticMarkup } from "react-dom/server";
import { Button, buttonClass, DropdownMenu, focusableIndexes, Select, resolveSelected, Input, Textarea, describedBy, Tabs, Chip, Sheet, moveIndex, typeahead, openReducer, isOutside, cx, lockScroll, ChipGroup, TextLink } from "../src/components/ui";
import { palette } from "./helpers/styles";
import { DataTable } from "../src/components/page/DataTable";
import { PageShell } from "../src/components/page/PageShell";
import { SourceFooter } from "../src/components/page/SourceFooter";
import { readdirSync, readFileSync } from "node:fs";

test("moveIndex wraps vertically", () => { equal(moveIndex("ArrowDown", 2, 3), 0); equal(moveIndex("ArrowUp", 0, 3), 2); equal(moveIndex("Home", 1, 3), 0); equal(moveIndex("End", 0, 3), 2); equal(moveIndex("Enter", 0, 3), null); });
test("horizontal navigation respects axis, wrap and disabled choices", () => {
  equal(moveIndex("ArrowLeft", 0, 3, "horizontal"), 2); equal(moveIndex("ArrowRight", 2, 3, "horizontal"), 0); equal(moveIndex("ArrowLeft", 0, 3), null); equal(moveIndex("ArrowDown", 0, 3, "vertical", [false, true, false]), 2); equal(moveIndex("ArrowDown", 0, 1, "vertical", [true]), null); equal(moveIndex("Home", 0, 0), null);
  equal(moveIndex("ArrowUp", -1, 3), 2); equal(moveIndex("ArrowDown", -1, 3), 0);
});
test("typeahead cycles from the current match", () => { const labels = ["Kansas", "Kentucky", "Ohio"]; equal(typeahead(labels, "K", 0), 1); equal(typeahead(labels, " kAn ", 1), 0); equal(typeahead(labels, " ", 0), null); equal(typeahead(labels, "z", 0), null); });
test("popup transitions clear stale focus", () => {
  const closed = { open: false, active: -1 }; equal(openReducer(closed, { type: "move", active: 2 }), closed); const open = openReducer(closed, { type: "open", active: 0 }); deepEqual(open, { open: true, active: 0 }); deepEqual(openReducer(open, { type: "move", active: 2 }), { open: true, active: 2 });
  deepEqual(openReducer(open, { type: "close" }), closed); deepEqual(openReducer(closed, { type: "toggle", active: 0 }), open); deepEqual(openReducer(open, { type: "toggle", active: 0 }), closed); const inside = {} as Node; const root = { contains: (node: Node) => node === inside } as Node; equal(isOutside(inside, null, root), false);
  equal(isOutside({} as Node, root), true); equal(isOutside(null, root), false);
});
test("button variants handle links, accessible icon labels and busy states", () => {
  equal(cx("a", false, null, undefined, "b"), "a b"); equal(buttonClass({}), "ui-btn ui-btn--secondary ui-btn--md"); match(buttonClass({ fullWidth: true, loading: true }), /ui-btn--full is-loading/); match(html(h(Button, {})), /type="button"/); const link = html(h(Button, { href: "/ask" })); match(link, /<a .*href="\/ask"/);
  assert.doesNotMatch(link, /type=/); const external = html(h(Button, { href: "https://example.org", external: true })); match(external, /target="_blank" rel="noopener noreferrer"/); match(external, /<svg/); const disabled = html(h(Button, { href: "/ask", disabled: true })); match(disabled, /aria-disabled="true" tabindex="-1"/);
  assert.doesNotMatch(disabled, /href=/); const busy = html(h(Button, { loading: true }, "Save")); for (const check of [/aria-busy="true"/, /disabled=""/, /ui-spinner/, /Save/]) match(busy, check); match(html(h(Button, { variant: "icon", "aria-label": "Close", leadingIcon: "close" })), /aria-label="Close"/);
});
test("dropdown exposes only enabled actions for navigation", () => {
  const props = { label: "Menu", trigger: "Menu" }; const items: import("../src/components/ui").MenuItem[] = [{ kind: "heading", label: "Actions" }, { kind: "link", label: "Home", href: "/", current: true, badge: 3 }, { kind: "divider" }, { kind: "button", label: "Delete", danger: true, onSelect() { }, disabled: true }];
  deepEqual(focusableIndexes(items), [1]); const closed = html(h(DropdownMenu, props)); for (const check of [/aria-haspopup="menu"/, /aria-expanded="false"/, /aria-controls=/]) match(closed, check); match(html(h(DropdownMenu, { ...props, panel: "Details" })), /aria-haspopup="dialog"/);
  const menu = html(h(DropdownMenu, { ...props, items, defaultOpen: true })); equal(menu.match(/role="menuitem"/g)?.length, 2); for (const check of [/role="menu"/, /role="separator"/, /aria-current="page"/, /is-danger/, /ui-badge">3/]) match(menu, check);
});
test("select preserves GET values and exposes error text", () => {
  const options = [{ value: "KY", label: "Kentucky" }]; equal(resolveSelected(options, "KY"), options[0]); equal(resolveSelected(options, "OH"), undefined); const props = { label: "State", options, id: "st", name: "state" }; const markup = html(h(Select, { ...props, defaultValue: "KY", error: "Missing" }));
  for (const check of [/role="combobox"/, /aria-expanded="false"/, /ui-chev/, /type="hidden" name="state" value="KY"/, /aria-invalid="true"/, /aria-describedby="st-error"/, /Kentucky/]) match(markup, check); match(html(h(Select, { ...props, disabled: true })), /disabled="".*is-ph/);
});
test("field ids, feedback and clear affordance", () => {
  equal(describedBy("q"), undefined); equal(describedBy("q", "Hint", "Error"), "q-hint q-error"); const props = { label: "Search", id: "q", clearable: true }; const field = html(h(Input, { ...props, defaultValue: "KY", hint: "Hint", error: "Error", trailingSlot: "Slot" }));
  for (const check of [/for="q"/, /id="q"/, /aria-invalid="true"/, /aria-describedby="q-hint q-error"/, /role="alert"/, /aria-label="Clear"/, /Slot/]) match(field, check); assert.doesNotMatch(html(h(Input, props)), /aria-label="Clear"/); match(html(h(Textarea, { label: "Note" })), /ui-textarea/);
});
test("segmented tabs use roving focus and linked panels", () => {
  const tabs = ["a", "b"].map(id => ({ id, label: id, panel: id })); const markup = html(h(Tabs, { tabs, label: "Views", variant: "segmented", idBase: "v", value: "b" })); match(markup, /role="tablist" aria-label="Views"/); equal(markup.match(/aria-selected="true"/g)?.length, 1); match(markup, /aria-selected="true" tabindex="0"/);
  match(markup, /aria-selected="false" tabindex="-1"/); match(markup, /aria-controls="v-b"/); equal(markup.match(/hidden=""/g)?.length, 1); match(markup, /ui-tabs-ind/);
});
test("chip actions and toggles have distinct semantics", () => {
  const props = { children: "County" }; assert.doesNotMatch(html(h(Chip, props)), /aria-pressed/); const chip = html(h(Chip, { ...props, active: false, count: 0, onRemove() { } })); match(chip, /aria-pressed="false"/); match(chip, /ui-chip-n">0/); match(chip, /aria-label="Remove County"/);
  match(html(h(Chip, { ...props, href: "/", active: true })), /aria-current="page"/); match(html(h(ChipGroup, { label: "Filters", children: "All" })), /role="group"/);
});
test("sheet starts closed on server and restores scroll styles", () => {
  const markup = html(h(Sheet, { title: "Navigation", open: true, onClose() { }, children: "Body" })); match(markup, /<dialog class="ui-sheet" data-side="right" aria-labelledby=/); match(markup, /<h2 .*Navigation/); match(markup, /aria-label="Close"/); assert.doesNotMatch(markup, / open=/);
  const style = { overflow: "auto", paddingRight: "4px" }; const restore = lockScroll({ documentElement: { style, clientWidth: 500 } } as unknown as Document); equal(style.overflow, "hidden"); restore(); deepEqual(style, { overflow: "auto", paddingRight: "4px" });
});
test("chip remove label supports rich children", () => {
  const rich = html(h(Chip, { onRemove() { }, children: h("span", null, "KY") })); assert.doesNotMatch(rich, /\[object Object\]/); match(rich, /aria-label="Remove"/); const custom = html(h(Chip, { onRemove() { }, removeLabel: "Remove Kentucky", children: h("span", null, "KY") })); match(custom, /aria-label="Remove Kentucky"/);
});
test("TextLink distinguishes inline navigation from external links", () => {
  const local = html(h(TextLink, { href: "/states" }, "States")); match(local, /underline underline-offset-4 decoration-1/); assert.doesNotMatch(local, /target=/); const external = html(h(TextLink, { external: true, href: "https://www.fec.gov/" }, "FEC")); match(external, /target="_blank"/); match(external, /rel="noopener noreferrer"/);
});

describe("Palette contrast", () => {
  function luminance(hex: string): number { const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
  const dark = palette(); function token(colors: Map<string, string>, name: string) { const value = colors.get(name); assert.ok(value, name); return value; }
  function ratio(one: string, two: string): number { const a = luminance(one) + 0.05; const b = luminance(two) + 0.05; return Math.max(a, b) / Math.min(a, b); }
  test("accent, text and status tokens are AA on their surfaces and party is never the interface colour", () => {
    equal(token(dark, "accent").toLowerCase(), "#3c5aa6"); equal(token(dark, "link").toLowerCase(), "#a9c1f0"); equal(token(dark, "surface").toLowerCase(), "#1d232a"); equal(token(dark, "band").toLowerCase(), "#191e24"); equal(token(dark, "cream").toLowerCase(), "#f6f1e7");
    assert.ok(ratio(token(dark, "cream"), token(dark, "bg")) >= 7, "cream on bg"); assert.ok(ratio(token(dark, "map-ky"), token(dark, "map-1")) >= 3, "Kentucky stands out on the map"); equal(token(dark, "err").toLowerCase(), "#ff8f85");
    const hsl = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return { s: mx === mn ? 0 : (mx - mn) / mx }; }; assert.ok(hsl(token(dark, "accent")).s - hsl(token(dark, "party-d")).s >= 0.2, "brand blue vs D stripe saturation");
    equal(token(dark, "bg").toLowerCase(), "#14171a"); const surface = token(dark, "surface");
    for (const key of ["text", "text-muted", "link", "ok", "warn", "err", "chip-text"]) { const against = key === "chip-text" ? token(dark, "chip-bg") : surface; assert.ok(ratio(token(dark, key), against) >= 4.5, `dark ${key} on ${against}: ${ratio(token(dark, key), against)}`); }
    assert.ok(ratio(token(dark, "accent"), token(dark, "on-accent")) >= 4.5, `dark on-accent`); assert.ok(ratio(token(dark, "border-strong"), surface) >= 3, `dark border-strong`); assert.ok(ratio(token(dark, "accent-t"), token(dark, "bg")) >= 4.5, `dark accent text on bg`);
    for (const key of ["party-r", "party-d", "party-i"]) assert.ok(ratio(token(dark, key), token(dark, "surface")) >= 3, key);
  });
  test("dark text, party chips and chart series retain contrast on their own surfaces", () => {
    const pairs = [ ["text-muted", "surface", 4.5], ["text-subtle", "surface", 4.5], ["text-muted", "bg", 4.5], ["accent-t", "surface", 4.5], ["chip-text", "chip-bg", 4.5], ["link", "surface", 4.5], ["map-on", "map-1", 3], ["map-on", "map-0", 3], ["map-on", "map-hover", 3], ["focus", "bg", 3], ["ramp-2", "surface", 3] ] as const;
    for (const [first, second, minimum] of pairs) { const value = ratio(token(dark, first), token(dark, second)); assert.ok(value >= minimum, `${first} on ${second}: ${value}`); }
  });
});

Object.assign(globalThis, { React });
test("duplicate and blank columns have distinct header and body keys", () => {
  const cols = ["Value", "Value", "", ""].map((label, index) => ({ label, hideLabel: !label, rowHeader: index === 0, render: () => index, })); const table = DataTable({ rows: [1], keyOf: row => row, cols }); assert.ok(React.isValidElement<{ children: React.ReactNode }>(table)); const html = renderToStaticMarkup(table);
  equal(html.match(/scope="col"/g)?.length, 4); equal(html.match(/data-label=/g)?.length, 1); let rows = 0;
  function visit(node: React.ReactNode) {
    if (!React.isValidElement<{ children: React.ReactNode }>(node)) return;
    if (node.type === "tr") { rows++; const keys = React.Children.map(node.props.children, cell => { assert.ok(React.isValidElement(cell)); assert.notEqual(cell.key, null); return cell.key; }); equal(new Set(keys).size, cols.length); } else React.Children.forEach(node.props.children, visit);
  }
  visit(table); equal(rows, 2);
});
test("ledes and sources wrap block content in divs", () => {
  const block = React.createElement("section", null, "Details"); const shell = renderToStaticMarkup(PageShell({ title: "Guide", lede: block, sources: block })); const footer = renderToStaticMarkup(SourceFooter({ children: block })); const wrapped = /<div class="[^"]*"><section>Details<\/section><\/div>/g;
  equal(shell.match(wrapped)?.length, 2); match(footer, wrapped);
});
test("public views use shared buttons and avoid pill radii", () => {
  for (const file of readdirSync("src", { recursive: true, encoding: "utf8" }).filter(path => /\.(tsx|css)$/.test(path))) {
    const source = readFileSync("src/" + file, "utf8");
    if (!file.startsWith("components/ui/")) assert.doesNotMatch(source, /<button\b/, file);
    assert.doesNotMatch(source, /rounded-full|border-radius:\s*999+px/, file);
  }
});
