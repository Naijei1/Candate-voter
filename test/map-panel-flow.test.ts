import { doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React, { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GuidePanel } from "../src/components/map/GuidePanel";
import { PanelPeople } from "../src/components/map/PanelParts";
import { DistrictPanel, StatePanel } from "../src/components/map/StatePanel";
import { districtRegion } from "../src/lib/hooks";
import { electionMapData } from "../src/lib/view";

Object.assign(globalThis, { React });

const data = electionMapData();
const regions = data.districts.map((row) => ({ ...districtRegion(data.state.code, row.code, row), featured: !!row.people.length }));
const marshall = data.counties.find((row) => row.name === "Marshall") ?? data.counties[0];
const house = data.districts.find((row) => row.code === "01") ?? data.districts[0];
const noop = () => {};

function text(html: string) {
  return html.replace(/<!--.*?-->/g, "");
}

function guide(over: Partial<Parameters<typeof GuidePanel>[0]> = {}) {
  return text(renderToStaticMarkup(h(GuidePanel, {
    data,
    base: "guide",
    panelId: "guide-panel",
    regions,
    active: "KY-01",
    level: "federal",
    onLevel: noop,
    fed: "house",
    onFed: noop,
    county: marshall.fips,
    onCounty: noop,
    ...over,
  })));
}

function primaries(html: string) {
  return html.match(/ui-btn--primary/g)?.length ?? 0;
}

test("PanelPeople links only when a row has an href", () => {
  const linked = text(renderToStaticMarkup(h(PanelPeople, {
    label: "Candidates",
    people: [{ id: "a", name: "Ada Lovelace", partyTag: "Independent", href: "/candidates/a" }],
  })));
  match(linked, /<a[^>]*class="pp"/);
  match(linked, /<svg/);
  const flat = text(renderToStaticMarkup(h(PanelPeople, {
    label: "Officers",
    people: [{ id: "b", name: "Grace Hopper", partyTag: "Independent" }],
  })));
  doesNotMatch(flat, /<a[\s>]/);
  match(flat, /pp-static/);
});

test("GuidePanel House KY-01 shows the race button and candidate links", () => {
  const html = guide({ active: "KY-01", fed: "house", level: "federal" });
  match(html, /href="\/races\/2026-house-KY-01"/);
  match(html, /View District 1 race/);
  ok(house.people.length);
  for (const person of house.people) match(html, new RegExp('href="/candidates/' + person.id + '"'));
});

test("GuidePanel Senate has the race button, no county select, and flat senators", () => {
  const html = guide({ fed: "senate", level: "federal" });
  ok(data.senate);
  match(html, new RegExp('href="/races/' + data.senate!.raceId + '"'));
  match(html, /View U.S. Senate race/);
  doesNotMatch(html, /<select/);
  match(html, /pp-static/);
  match(html, /Senators now/);
});

test("GuidePanel Officers has the officeholders button and no select", () => {
  const html = guide({ level: "officers" });
  match(html, /href="\/states\/ky#statewide"/);
  match(html, /See who holds office now/);
  doesNotMatch(html, /<select/);
});

test("GuidePanel Local has the county offices button and encoded ballot link", () => {
  const html = guide({ level: "local", county: marshall.fips });
  match(html, /href="\/local\/marshall"/);
  match(html, /View Marshall County’s local offices/);
  match(html, /href="\/ballot\?county=Marshall"/);
  match(html, /See federal races/);
});

test("each GuidePanel view has one primary button and no text link", () => {
  const views = [
    guide({ active: "KY-01", fed: "house", level: "federal" }),
    guide({ fed: "senate", level: "federal" }),
    guide({ level: "officers" }),
    guide({ level: "local", county: marshall.fips }),
  ];
  for (const html of views) {
    equal(primaries(html), 1);
    doesNotMatch(html, /text-link/);
  }
});

test("GuidePanel House with no district shows the hint and no primary button", () => {
  const html = guide({ active: null, fed: "house", level: "federal" });
  match(html, /Choose a district to see who’s running\./);
  equal(primaries(html), 0);
});

test("GuidePanel House has no district dropdown", () => {
  for (const active of ["KY-01", null]) {
    doesNotMatch(guide({ active, fed: "house", level: "federal" }), /<select|U\.S\. House district</);
  }
});

test("DistrictPanel uses profiles to decide candidate links", () => {
  const map = {
    viewBox: "0 0 10 10",
    regions: [{
      id: "NY-01",
      label: "District 1",
      d: "M0 0h10v10Z",
      x: 5,
      y: 5,
      featured: true,
      href: "/races/2026-house-NY-01",
      raceId: "2026-house-NY-01",
      candidates: [{ id: "ny-1", name: "Pat Example", party: "Democratic" }],
    }],
  };
  const closed = text(renderToStaticMarkup(h(DistrictPanel, { map, retry: noop, district: "NY-01", profiles: false })));
  match(closed, /View District 1 race/);
  match(closed, /href="\/races\/2026-house-NY-01"/);
  doesNotMatch(closed, /\/candidates\//);
  const open = text(renderToStaticMarkup(h(DistrictPanel, { map, retry: noop, district: "NY-01", profiles: true })));
  match(open, /href="\/candidates\/ny-1"/);
});

test("DistrictPanel without href or candidates shows no broken race button", () => {
  const map = {
    viewBox: "0 0 10 10",
    regions: [{
      id: "NY-02",
      label: "District 2",
      d: "M0 0h10v10Z",
      x: 5,
      y: 5,
      featured: false,
      href: undefined,
      raceId: undefined,
      candidates: [],
    }],
  };
  const html = text(renderToStaticMarkup(h(DistrictPanel, { map, retry: noop, district: "NY-02", profiles: false })));
  doesNotMatch(html, /ui-btn--primary/);
  doesNotMatch(html, /href="\/races\//);
  match(html, /Candidates for District 2 are not in our records yet\./);
});

test("StatePanel for New York offers the full state page button", () => {
  const html = text(renderToStaticMarkup(h(StatePanel, {
    row: { code: "NY", name: "New York", href: "/states/ny", covered: false, houseDistricts: 26 },
    id: "states",
    back: noop,
    children: "Districts",
  })));
  match(html, /Open full New York page/);
  match(html, /href="\/states\/ny"/);
});

test("PanelParts and StatePanel stay free of Kentucky literals", () => {
  for (const file of ["src/components/map/PanelParts.tsx", "src/components/map/StatePanel.tsx"]) {
    const source = readFileSync(file, "utf8");
    doesNotMatch(source, /Kentucky/);
    doesNotMatch(source, /"KY"/);
  }
});
