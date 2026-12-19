import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { Button, buttonClass, DropdownMenu, focusableIndexes, Select, resolveSelected, Input, Textarea, describedBy, Tabs, Chip, Sheet, moveIndex, typeahead, openReducer, isOutside, cx } from "../src/components/ui";
test("moveIndex wraps vertically", () => {
  assert.equal(moveIndex("ArrowDown", 2, 3), 0);
  assert.equal(moveIndex("ArrowUp", 0, 3), 2);
  assert.equal(moveIndex("Home", 1, 3), 0);
  assert.equal(moveIndex("End", 0, 3), 2);
  assert.equal(moveIndex("Enter", 0, 3), null);
});
import { readdirSync, readFileSync } from "node:fs";
import { lockScroll, ChipGroup } from "../src/components/ui";
test("horizontal navigation respects axis, wrap and disabled choices", () => {
  assert.equal(moveIndex("ArrowLeft", 0, 3, "horizontal"), 2);
  assert.equal(moveIndex("ArrowRight", 2, 3, "horizontal"), 0);
  assert.equal(moveIndex("ArrowLeft", 0, 3), null);
  assert.equal(moveIndex("ArrowDown", 0, 3, "vertical", [false, true, false]), 2);
  assert.equal(moveIndex("ArrowDown", 0, 1, "vertical", [true]), null);
  assert.equal(moveIndex("Home", 0, 0), null);
  assert.equal(moveIndex("ArrowUp", -1, 3), 2);
  assert.equal(moveIndex("ArrowDown", -1, 3), 0);
});
test("typeahead cycles from the current match", () => {
  const labels = ["Kansas", "Kentucky", "Ohio"];
  assert.equal(typeahead(labels, "K", 0), 1);
  assert.equal(typeahead(labels, " kAn ", 1), 0);
  assert.equal(typeahead(labels, " ", 0), null);
  assert.equal(typeahead(labels, "z", 0), null);
});
test("popup transitions clear stale focus", () => {
  const closed = {
    open: false,
    active: -1
  };
  assert.equal(openReducer(closed, {
    type: "move",
    active: 2
  }), closed);
  const open = openReducer(closed, {
    type: "open",
    active: 0
  });
  assert.deepEqual(open, {
    open: true,
    active: 0
  });
  assert.deepEqual(openReducer(open, {
    type: "move",
    active: 2
  }), {
    open: true,
    active: 2
  });
  assert.deepEqual(openReducer(open, {
    type: "close"
  }), closed);
  assert.deepEqual(openReducer(closed, {
    type: "toggle",
    active: 0
  }), open);
  assert.deepEqual(openReducer(open, {
    type: "toggle",
    active: 0
  }), closed);
  const inside = {} as Node;
  const root = {
    contains: (node: Node) => node === inside
  } as Node;
  assert.equal(isOutside(inside, null, root), false);
  assert.equal(isOutside({} as Node, root), true);
  assert.equal(isOutside(null, root), false);
});
test("button variants handle links, accessible icon labels and busy states", () => {
  assert.equal(cx("a", false, null, undefined, "b"), "a b");
  assert.equal(buttonClass({}), "ui-btn ui-btn--secondary ui-btn--md");
  assert.match(buttonClass({
    fullWidth: true,
    loading: true
  }), /ui-btn--full is-loading/);
  assert.match(html(h(Button, {})), /type="button"/);
  const link = html(h(Button, {
    href: "/ask"
  }));
  assert.match(link, /<a .*href="\/ask"/);
  assert.doesNotMatch(link, /type=/);
  const external = html(h(Button, {
    href: "https://example.org",
    external: true
  }));
  assert.match(external, /target="_blank" rel="noopener noreferrer"/);
  assert.match(external, /<svg/);
  const disabled = html(h(Button, {
    href: "/ask",
    disabled: true
  }));
  assert.match(disabled, /aria-disabled="true" tabindex="-1"/);
  assert.doesNotMatch(disabled, /href=/);
  const busy = html(h(Button, {
    loading: true
  }, "Save"));
  for (const check of [/aria-busy="true"/, /disabled=""/, /ui-spinner/, /Save/]) assert.match(busy, check);
  assert.match(html(h(Button, {
    variant: "icon",
    "aria-label": "Close",
    leadingIcon: "close"
  })), /aria-label="Close"/);
});
test("dropdown exposes only enabled actions for navigation", () => {
  const props = {
    label: "Menu",
    trigger: "Menu"
  };
  const items: import("../src/components/ui").MenuItem[] = [{
    kind: "heading",
    label: "Actions"
  }, {
    kind: "link",
    label: "Home",
    href: "/",
    current: true,
    badge: 3
  }, {
    kind: "divider"
  }, {
    kind: "button",
    label: "Delete",
    danger: true,
    onSelect() { },
    disabled: true
  }];
  assert.deepEqual(focusableIndexes(items), [1]);
  const closed = html(h(DropdownMenu, props));
  for (const check of [/aria-haspopup="menu"/, /aria-expanded="false"/, /aria-controls=/]) assert.match(closed, check);
  assert.match(html(h(DropdownMenu, {
    ...props,
    panel: "Details"
  })), /aria-haspopup="dialog"/);
  const menu = html(h(DropdownMenu, {
    ...props,
    items,
    defaultOpen: true
  }));
  assert.equal(menu.match(/role="menuitem"/g)?.length, 2);
  for (const check of [/role="menu"/, /role="separator"/, /aria-current="page"/, /is-danger/, /ui-badge">3/]) assert.match(menu, check);
});
test("select preserves GET values and exposes error text", () => {
  const options = [{
    value: "KY",
    label: "Kentucky"
  }];
  assert.equal(resolveSelected(options, "KY"), options[0]);
  assert.equal(resolveSelected(options, "OH"), undefined);
  const props = {
    label: "State",
    options,
    id: "st",
    name: "state"
  };
  const markup = html(h(Select, {
    ...props,
    defaultValue: "KY",
    error: "Missing"
  }));
  for (const check of [/role="combobox"/, /aria-expanded="false"/, /ui-chev/, /type="hidden" name="state" value="KY"/, /aria-invalid="true"/, /aria-describedby="st-error"/, /Kentucky/]) assert.match(markup, check);
  assert.match(html(h(Select, {
    ...props,
    disabled: true
  })), /disabled="".*is-ph/);
});
test("field ids, feedback and clear affordance", () => {
  assert.equal(describedBy("q"), undefined);
  assert.equal(describedBy("q", "Hint", "Error"), "q-hint q-error");
  const props = {
    label: "Search",
    id: "q",
    clearable: true
  };
  const field = html(h(Input, {
    ...props,
    defaultValue: "KY",
    hint: "Hint",
    error: "Error",
    trailingSlot: "Slot"
  }));
  for (const check of [/for="q"/, /id="q"/, /aria-invalid="true"/, /aria-describedby="q-hint q-error"/, /role="alert"/, /aria-label="Clear"/, /Slot/]) assert.match(field, check);
  assert.doesNotMatch(html(h(Input, props)), /aria-label="Clear"/);
  assert.match(html(h(Textarea, {
    label: "Note"
  })), /ui-textarea/);
});
test("segmented tabs use roving focus and linked panels", () => {
  const tabs = ["a", "b"].map(id => ({
    id,
    label: id,
    panel: id
  }));
  const markup = html(h(Tabs, {
    tabs,
    label: "Views",
    variant: "segmented",
    idBase: "v",
    value: "b"
  }));
  assert.match(markup, /role="tablist" aria-label="Views"/);
  assert.equal(markup.match(/aria-selected="true"/g)?.length, 1);
  assert.match(markup, /aria-selected="true" tabindex="0"/);
  assert.match(markup, /aria-selected="false" tabindex="-1"/);
  assert.match(markup, /aria-controls="v-b"/);
  assert.equal(markup.match(/hidden=""/g)?.length, 1);
  assert.match(markup, /ui-tabs-ind/);
});
test("chip actions and toggles have distinct semantics", () => {
  const props = {
    children: "County"
  };
  assert.doesNotMatch(html(h(Chip, props)), /aria-pressed/);
  const chip = html(h(Chip, {
    ...props,
    active: false,
    count: 0,
    onRemove() { }
  }));
  assert.match(chip, /aria-pressed="false"/);
  assert.match(chip, /ui-chip-n">0/);
  assert.match(chip, /aria-label="Remove County"/);
  assert.match(html(h(Chip, {
    ...props,
    href: "/",
    active: true
  })), /aria-current="page"/);
  assert.match(html(h(ChipGroup, {
    label: "Filters",
    children: "All"
  })), /role="group"/);
});
test("sheet starts closed on server and restores scroll styles", () => {
  const markup = html(h(Sheet, {
    title: "Navigation",
    open: true,
    onClose() { },
    children: "Body"
  }));
  assert.match(markup, /<dialog class="ui-sheet" data-side="right" aria-labelledby=/);
  assert.match(markup, /<h2 .*Navigation/);
  assert.match(markup, /aria-label="Close"/);
  assert.doesNotMatch(markup, / open=/);
  const style = {
    overflow: "auto",
    paddingRight: "4px"
  };
  const restore = lockScroll({
    documentElement: {
      style,
      clientWidth: 500
    }
  } as unknown as Document);
  assert.equal(style.overflow, "hidden");
  restore();
  assert.deepEqual(style, {
    overflow: "auto",
    paddingRight: "4px"
  });
});
test("shared controls keep colors in CSS and contain no comments", () => {
  const dir = "src/components/ui/";
  for (const path of [...readdirSync(dir).filter(f => /\.tsx?$/.test(f)).map(f => dir + f), "src/styles/ui.css"]) {
    const source = readFileSync(path, "utf8").replace(/https?:\/\//g, "");
    assert.doesNotMatch(source, /\/\/|\/\*|style=\{\{[^}]*color:/i, path);
  }
});

test("opus review regressions: chip remove label and zip focus ring", () => {
  const rich = html(h(Chip, {
    onRemove() { },
    children: h("span", null, "KY")
  }));
  assert.doesNotMatch(rich, /\[object Object\]/);
  assert.match(rich, /aria-label="Remove"/);
  const custom = html(h(Chip, {
    onRemove() { },
    removeLabel: "Remove Kentucky",
    children: h("span", null, "KY")
  }));
  assert.match(custom, /aria-label="Remove Kentucky"/);
  const uiCss = readFileSync(new URL("../src/styles/ui.css", import.meta.url), "utf8");
  assert.match(uiCss, /:is\(\.ab-f,\.zipf-f\):focus-within\{outline:2px solid var\(--focus\)/);
});
