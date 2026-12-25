import { deepEqual, doesNotMatch, equal, match } from "node:assert/strict"; import test, { type TestContext } from "node:test"; import React from "react";
import { renderToStaticMarkup } from "react-dom/server"; import { GeoExplorer } from "../src/components/GeoExplorer";
import { GeoMap, nearestRegion, type GeoMapProps } from "../src/components/GeoMap";
import { ElectionMap, zipSelection } from "../src/components/tv/client/home/ElectionMap"; import { zipLookupBody } from "../src/lib/api";
import { stateRegions } from "../src/lib/geo"; import { normalizeRegionId } from "../src/lib/region"; import { electionMapData } from "../src/lib/view"; import { hasFullGuide, isStateCode, stateConfig } from "../src/lib/model";

const regions = [
  { id: "KY-01", d: "M0 0h10v10Z", label: "District 1", x: 5, y: 5, featured: true },
  { id: "KY-06", d: "M10 0h10v10Z", label: "District 6", x: 15, y: 5 },
];
const props: GeoMapProps = {
  kind: "district", idBase: "test", label: "Kentucky", viewBox: "0 0 20 10", regions, selected: "06", onSelect: () => { },
};

test("canonical map IDs and directional navigation", () => {
  equal(normalizeRegionId("state", " tx "), "TX");
  for (const id of ["2026-house-ky-6", "KY06", "ky-6", "KY-06"]) equal(normalizeRegionId("district", id), "KY-06");
  for (const id of [0, "00", "AL", "at-large"]) equal(normalizeRegionId("district", id, "AK"), "AK-00");
  for (const id of ["XX-01", "KY07", "AK-01", "KY-AL", null]) equal(normalizeRegionId("district", id), null);
  for (const id of ["067", 21067, "67"]) equal(normalizeRegionId("county", id, "KY"), "21067");
  equal(normalizeRegionId("district", "7", "KY"), null);
  equal(normalizeRegionId("county", "12abc"), null);
  equal(nearestRegion(regions, "KY-01", [1, 0]), "KY-06");
  equal(nearestRegion(regions, "KY-06", [1, 0]), undefined);
});

test("actual paths have uniform base and selected paints in stable layers", () => {
  const html = renderToStaticMarkup(React.createElement(GeoMap, props));
  deepEqual([...html.matchAll(/data-layer="(\w+)"/g)].map(item => item[1]), ["base", "hover", "selected", "focus", "labels"]);
  const base = html.slice(html.indexOf('data-layer="base"'), html.indexOf('data-layer="hover"'));
  deepEqual([...new Set([...base.matchAll(/<path [^>]*?\sfill="([^"]+)"/g)].map(item => item[1]))], ["#171E2E"]);
  doesNotMatch(html, /#1E2B45|#3D5584/);
  match(html, /fill="#171E2E" stroke="#2A364F" stroke-width="0.9"/);
  match(html, /data-layer="selected" pointer-events="none"[^>]*><path data-region-id="KY-06"[^>]*fill="#3C5AA6" stroke="#9BB6F7" stroke-width="1.8"/);
  equal(html.match(/aria-pressed="true"/g)?.length, 1);
  equal(html.match(/tabindex="0"/g)?.length, 1);
});

function hooks(context: TestContext, runEffects = false) {
  const state: unknown[] = [];
  let index = 0;
  context.mock.method(React, "useState", (initial: unknown) => {
    const slot = index++;
    if (!(slot in state)) state[slot] = typeof initial === "function" ? initial() : initial;
    return [state[slot], (next: unknown) => {
      state[slot] = typeof next === "function" ? next(state[slot]) : next;
    }];
  });
  context.mock.method(React, "useMemo", (factory: () => unknown) => factory());
  context.mock.method(React, "useCallback", (callback: unknown) => callback);
  context.mock.method(React, "useLayoutEffect", () => {});
  context.mock.method(React, "useRef", (current: unknown) => ({ current }));
  context.mock.method(React, "useEffect", (effect: () => void) => { if (runEffects) effect(); });
  return () => { index = 0; };
}

function baseButtons(svg: ReturnType<typeof GeoMap>) {
  const layer = svg.props.children[0];
  return layer.type.type(layer.props).props.children;
}

function regionEvent(index: number) {
  return { currentTarget: { dataset: { id: regions[index].id } } };
}

test("hover overlays clear on both leave events, ignore touch and never cover selection", context => {
  const reset = hooks(context);
  function draw() {
    reset();
    const svg = GeoMap(props);
    return { html: renderToStaticMarkup(svg), buttons: baseButtons(svg), root: svg.props };
  }
  for (const leave of ["onPointerLeave", "onMouseLeave"]) {
    const { buttons, root } = draw();
    buttons[0].props.onPointerEnter({ ...regionEvent(0), pointerType: "touch" });
    doesNotMatch(draw().html, /data-hovered/);
    buttons[1].props.onPointerEnter({ ...regionEvent(1), pointerType: "mouse" });
    doesNotMatch(draw().html, /data-hovered/);
    for (const target of [buttons[0].props, root]) {
      buttons[0].props.onPointerEnter({ ...regionEvent(0), pointerType: "mouse" });
      match(draw().html, /data-hovered="true".*data-layer="hover"[^>]*><path[^>]*fill="#243456" stroke="#6B8CE0" stroke-width="1.3".*data-layer="selected"/);
      target[leave](regionEvent(0));
      doesNotMatch(draw().html, /data-hovered|#243456/);
    }
  }
});

test("40507 lookup, dropdown, map activation and panel share a district", context => {
  const reset = hooks(context);
  const payload = zipLookupBody({ zip: "40507", year: 2026, hit: { state: "KY", districts: ["06"] }, races: [] });
  const { postal, district } = zipSelection(payload);
  equal(postal, "KY");
  equal(district, "KY-06");
  function draw() {
    reset();
    const grid = GeoExplorer({ ...props, initial: district, selectLabel: "District", panel: id => id });
    const [left, right] = grid.props.children;
    const [select, panel] = left.props.children;
    const svg = GeoMap(right.props.children[0].props);
    const buttons = baseButtons(svg);
    const pressed = buttons.filter((button: React.ReactElement<{ "aria-pressed": boolean; }>) => button.props["aria-pressed"]);
    equal(pressed.length, 1);
    equal(pressed[0].props["data-region-id"], select.props.value);
    equal(panel.props.children, select.props.value);
    return { select: select.props, buttons };
  }
  equal(draw().select.value, "KY-06");
  draw().buttons[0].props.onClick(regionEvent(0));
  equal(draw().select.value, "KY-01");
  draw().select.onChange("KY-06");
  equal(draw().select.value, "KY-06");
  draw().buttons[0].props.onKeyDown({ ...regionEvent(0), key: " ", preventDefault() { } });
  equal(draw().select.value, "KY-01");
});

test("Home receives ZIP results after a different state was selected", context => {
  const reset = hooks(context, true);
  context.mock.method(React, "useId", () => "home");
  const events = new EventTarget();
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, { window: events, React });
  context.after(() => { for (const key of ["window", "React"]) previous[key] ? Object.defineProperty(globalThis, key, previous[key]) : Reflect.deleteProperty(globalThis, key); });
  const usMap = stateRegions();
  const states = usMap.regions.map(row => ({ code: row.id, name: row.label, covered: isStateCode(row.id) && hasFullGuide(stateConfig(row.id)), href: row.href! }));
  const data = electionMapData();
  function draw() {
    reset();
    const maps: GeoMapProps[] = [];
    function visit(node: React.ReactNode) {
      React.Children.forEach(node, child => {
        if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return;
        if (child.type === GeoMap) maps.push(child.props as GeoMapProps);
        else visit(child.props.children);
      });
    }
    visit(ElectionMap({ data, states, usMap }));
    return maps;
  }
  draw()[0].onSelect("TX");
  equal(draw()[0].selected, "TX");
  const detail = zipLookupBody({ zip: "40507", year: 2026, hit: { state: "KY", districts: ["6"] }, races: [] });
  events.dispatchEvent(new CustomEvent("vote:zip", { detail }));
  deepEqual(draw().map(row => row.selected), ["KY", "KY-06"]);
});

test("split ZIP highlights only the state and leaves the district unchosen", context => {
  const reset = hooks(context, true);
  context.mock.method(React, "useId", () => "home");
  const events = new EventTarget();
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, { window: events, React });
  context.after(() => { for (const key of ["window", "React"]) previous[key] ? Object.defineProperty(globalThis, key, previous[key]) : Reflect.deleteProperty(globalThis, key); });
  const usMap = stateRegions();
  const states = usMap.regions.map(row => ({ code: row.id, name: row.label, covered: isStateCode(row.id) && hasFullGuide(stateConfig(row.id)), href: row.href! }));
  const data = electionMapData();
  function draw() {
    reset();
    const maps: GeoMapProps[] = [];
    function visit(node: React.ReactNode) {
      React.Children.forEach(node, child => {
        if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return;
        if (child.type === GeoMap) maps.push(child.props as GeoMapProps);
        else visit(child.props.children);
      });
    }
    visit(ElectionMap({ data, states, usMap }));
    return maps;
  }
  const split = zipLookupBody({ zip: "40241", year: 2026, hit: { state: "KY", districts: ["3", "4"] }, races: [] });
  deepEqual(zipSelection(split), { postal: "KY", district: null });
  equal(draw()[0].selected, null);
  events.dispatchEvent(new CustomEvent("vote:zip", { detail: split }));
  equal(draw()[0].selected, "KY");
  equal(draw().some(row => row.kind === "district" && row.selected), false);
  const single = zipLookupBody({ zip: "40507", year: 2026, hit: { state: "KY", districts: ["6"] }, races: [] });
  events.dispatchEvent(new CustomEvent("vote:zip", { detail: single }));
  deepEqual(draw().map(row => row.selected), ["KY", "KY-06"]);
});

test("public API docs routes stay available", async () => {
  const llms = await (await import("../src/app/llms.txt/route")).GET(new Request("https://voter.naijei.com/llms.txt"));
  equal(llms.status, 200);
  match(await llms.text(), /https:\/\/voter\.naijei\.com\/openapi\.yaml/);
  const openapi = await (await import("../src/app/openapi.yaml/route")).GET(new Request("https://voter.naijei.com/openapi.yaml"));
  equal(openapi.status, 200);
  const doc = await openapi.text();
  match(doc, /^openapi: 3\.0\.3/);
  doesNotMatch(doc, /__SERVER_URL__/);
});

test("multi-word typeahead keeps Space in the query", context => {
  const reset = hooks(context);
  const picks: string[] = [];
  const clicks: string[] = [];
  const focus: string[] = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { configurable: true, value: { getElementById(id: string) { return { focus() { focus.push(id); } }; } } });
  context.after(() => { if (previous) Object.defineProperty(globalThis, "document", previous); else Reflect.deleteProperty(globalThis, "document"); });
  const map = stateRegions();
  function type(text: string, href: boolean) {
    picks.length = 0;
    clicks.length = 0;
    focus.length = 0;
    reset();
    const svg = GeoMap({
      kind: "state", idBase: "type", label: "States", viewBox: map.viewBox, regions: map.regions, selected: null,
      onSelect: id => picks.push(id), hrefFor: href ? id => `/states/${id.toLowerCase()}#races` : undefined,
    });
    const buttons = baseButtons(svg) as Array<React.ReactElement<{ "data-region-id": string; onKeyDown: (event: { key: string; currentTarget: { dataset: { id: string }; dispatchEvent: () => boolean }; preventDefault: () => void; metaKey: boolean; ctrlKey: boolean; altKey: boolean }) => void }>>;
    const byId = new Map(buttons.map(button => [button.props["data-region-id"], button]));
    let id = "AK";
    for (const key of text) {
      byId.get(id)!.props.onKeyDown({
        key, currentTarget: { dataset: { id }, dispatchEvent() { clicks.push(id); return true; } },
        preventDefault() { }, metaKey: false, ctrlKey: false, altKey: false,
      });
      const last = focus.at(-1);
      if (last?.startsWith("type-")) id = last.slice(5);
    }
    return id;
  }
  equal(type("new york", false), "NY");
  deepEqual(picks, []);
  equal(type("north carolina", false), "NC");
  deepEqual(picks, []);
  equal(type("new york", true), "NY");
  deepEqual(clicks, []);
  equal(type("north carolina", true), "NC");
  deepEqual(clicks, []);
});

test("selection reuses memoized geometry and updates the selected path and labels", context => {
  const reset = hooks(context);
  const slots: { deps: unknown[]; value: unknown }[] = [];
  let index = 0;
  context.mock.method(React, "useMemo", (factory: () => unknown, deps: unknown[]) => {
    const slot = index++;
    const previous = slots[slot];
    if (!previous || deps.some((dep, i) => dep !== previous.deps[i])) {
      slots[slot] = { deps, value: factory() };
    }
    return slots[slot].value;
  });
  function draw(selected: string) {
    reset();
    index = 0;
    const [base, , overlay, , labels] = GeoMap({ ...props, selected }).props.children;
    return { base, labels, path: overlay.props.children.props.d };
  }
  const first = draw("01");
  equal(first.base.type.$$typeof, Symbol.for("react.memo"));
  equal(draw("01").labels, first.labels);
  const second = draw("06");
  equal(second.base.props.byId, first.base.props.byId);
  equal(second.base.props.ordered, first.base.props.ordered);
  equal(first.path, regions[0].d);
  equal(second.path, regions[1].d);
  equal(second.base.props.tab.id, "KY-06");
  equal(second.labels.props.children[1].props.fill, "#FFFFFF");
});
