import { doesNotMatch, equal, match } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { GeoExplorer } from "../src/components/GeoExplorer";
import { GeoMap } from "../src/components/GeoMap";
import { ZoomMap, useZoom } from "../src/components/map/ZoomMap";
import { counted } from "../src/components/tv/Congress";
import { stateRows } from "../src/components/tv/StateExplorer";
import { stateRegions } from "../src/lib/geo";
import { readStateParam } from "../src/lib/map/urlState";

Object.assign(globalThis, { React });

type PageProps = { params: Promise<object> };
type PageModule = { default: (props: PageProps) => ReactNode | Promise<ReactNode> };

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>, params: object): Promise<string> {
  const { default: Page } = (await load()) as PageModule;
  return html(await Page({ params: Promise.resolve(params) }));
}

const source = (f: string) => readFileSync("src/" + f, "utf8");
const blockComment = new RegExp("/" + "\\*");
const jsxComment = new RegExp("\\{" + "/\\*");
const lintOff = new RegExp("eslint" + "-disable");
const typeOff = new RegExp("@ts" + "-ignore");
const lineComment = new RegExp("(^|[^:])//\\s", "m");
const radial = new RegExp("radial" + "-gradient");
const gold = new RegExp("go" + "ld|#d4af37|#ffd700|#c9a227", "i");
const banned: RegExp[] = [
  /class="won"/,
  />Won</,
  /· Won/,
  />\s*Winners?\s*</,
  /\bWinners?:/,
  /class="[^"]*\bwinner/,
  /\bdeclared\s+(?:the\s+)?winners?\b/i,
  /\bthe\s+winner\s+is\b/i,
  /\b(?:election|primary|race|general|senate|house|projected|certified|democrat(?:ic)?|republican|gop|kentucky|ky-\d+)\s+winners?\b/i,
  /\b2026\s+winners?\b(?!\s+of\s+(?:the\s+)?Congressional App Challenge)/i,
  /\bwinners?\s+(?:of|in)\s+[^.!?\n]{0,40}\b(?:election|primary|race|general|senate|house|district)\b/i,
  /Election over/,
  /It is over\./,
  /See official results/,
  /lost the primary/,
  /did not run again/,
  /ran for Senate/,
  /ran again/,
  /Who won/,
  /Who ran in/,
  /Elected in/,
  /General election certified/,
  /general election was/,
  /members-elect/i,
  /Incoming Congress/,
  /Certified results/,
];
const regions = [
  { id: "KY-01", d: "M0 0h10v10Z", label: "District 1", x: 5, y: 5, featured: true },
  { id: "KY-06", d: "M10 0h10v10Z", label: "District 6", x: 15, y: 5 },
];

test("/states renders the explorer with small states on the map and the map key", async () => {
  const out = await html(h((await import("../src/app/states/page")).default));
  doesNotMatch(out, /role="combobox"/);
  match(out, /class="geo-key"/);
  match(out, /aria-label="Map key"/);
  match(out, /Select a state on the map to zoom into its U.S. House districts/);
  doesNotMatch(out, /Full ballot guide/);
  match(out, />State</);
  match(out, /Selected/);
  match(out, /data-zoom="us"/);
  doesNotMatch(out, /<select/);
  equal((out.match(/data-region-id="/g) ?? []).length >= 50, true);
  doesNotMatch(out, /aria-label="Small states"/);
  for (const code of ["CT", "DE", "MA", "MD", "NH", "NJ", "RI", "VT"]) match(out, new RegExp(`data-region-id="${code}"`));
});

test("ZoomMap without aside adds no map key (homepage contract)", () => {
  function Probe() { const model = useZoom("t", stateRows(), stateRegions()); return h(ZoomMap, { model, children: h(GeoMap, model.base) }); }
  const out = renderToStaticMarkup(h(Probe));
  match(out, /data-zoom="us"/);
  doesNotMatch(out, /aria-label="Small states"/);
  doesNotMatch(out, /role="combobox"/);
  doesNotMatch(out, /geo-key/);
});

test("Zoom anchors are intact", () => {
  const zoom = source("components/map/ZoomMap.tsx");
  match(zoom, /useViewBoxTween\(svg, target, done, arrived \? 0 : 400\)/);
  match(zoom, /event\.key === "Escape"/);
  match(zoom, /readStateParam\(location\.search\)/);
  match(zoom, /writeStateParam\(code, district\)/);
  match(zoom, /restore\.current = focusPanel \? code : null/);
  match(source("components/map/StatePanel.tsx"), /← All 50 states/);
  const home = source("components/tv/client/home/ElectionMap.tsx");
  match(home, /"vote:zip"/);
  match(home, /zoom\(postal,district,\{ focusPanel: false \}\)/);
});

test("URL state parses ?state=KY&district=KY-01", () => {
  equal(readStateParam("?state=KY&district=KY-01"), "KY");
});

test("SelectMenu is wired with no native Select", () => {
  doesNotMatch(source("components/map/ZoomMap.tsx"), /<SmallStatePills/);
  doesNotMatch(source("components/map/ZoomMap.tsx"), /<SelectMenu/);
  for (const file of ["components/GeoExplorer.tsx", "components/tv/client/StatePickers.tsx"]) {
    const text = source(file);
    match(text, /from "@\/components\/select-menu"|from "\.\/select-menu"/);
    match(text, /<SelectMenu/);
    doesNotMatch(text, /<Select\s/);
  }
});

test("district panel and legend have no dropdown or featured swatch", () => {
  doesNotMatch(source("components/map/StatePanel.tsx"), /SelectMenu|<Select\s|U\.S\. House district"/);
  doesNotMatch(source("components/map/GuidePanel.tsx"), /label="U\.S\. House district"/);
  doesNotMatch(source("components/GeoExplorer.tsx"), /featured|Candidates on file/);
  doesNotMatch(source("components/map/ZoomMap.tsx"), /<SmallStatePills/);
});

test("GeoExplorer keeps value and onChange on its first child", () => {
  const out = renderToStaticMarkup(h(GeoExplorer, { kind: "district", idBase: "t", label: "Kentucky", viewBox: "0 0 20 10", regions, initial: "KY-06", selectLabel: "District", panel: (id) => id }));
  match(out, /role="combobox"/);
  match(out, /District 6<\/span>/);
  match(out, /class="geo-x/);
  match(out, /data-region-id="KY-06"[^>]*aria-pressed="true"/);
  match(source("components/GeoExplorer.tsx"), /<SelectMenu label=\{selectLabel\} value=\{active \?\? ""\} onChange=\{change\}/);
});

test("/states/ky has crumbs, tabs and single district headings", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "ky" });
  match(out, /href="\/states"/);
  match(out, /id="races"/);
  match(out, /role="tablist" aria-label="Map level"/);
  match(out.replace(/<!--.*?-->/g, ""), /Candidates for House District 1/);
  match(out, /id="cpick"[^>]*role="combobox"/);
  match(out, /class="pick-w"/);
  match(out, /class="race-row"/);
  match(out, /class="race-faces"/);
  match(out, /office-cats/);
  match(out, /href="\/local"/);
  doesNotMatch(out, /<h3>District 1<\/h3>/);
  doesNotMatch(out, /flex flex-wrap gap-4 items-center py-4/);
  doesNotMatch(out, /<select/);
});

test("/states/oh has grammar fixes and no dead link", async () => {
  const out = await page(() => import("../src/app/states/[state]/page"), { state: "oh" });
  match(out, /href="\/states"/);
  match(out, /class="dm-grid"/);
  doesNotMatch(out, /ruled-l dlg/);
  doesNotMatch(out, /<dt>U\.S\. Senators<\/dt><dd class="num tabular-nums">1<\/dd>/);
  doesNotMatch(out, /\b1 U\.S\. Senators\b/);
  doesNotMatch(out, /\b1 U\.S\. Representatives\b/);
  doesNotMatch(out, /href="#local"/);
  doesNotMatch(out, /<select/);
});

test("/states/oh district panel is honest when FEC records fail", async () => {
  const out = (await page(() => import("../src/app/states/[state]/page"), { state: "oh" })).replace(/<!--.*?-->/g, "");
  if (/couldn’t load Ohio’s FEC filings/.test(out)) {
    match(out, /href="\/races\/2026-house-OH-01"/);
    match(out, /href="\/races\/2026-senate-OH"/);
    match(out, /Open a race to try again/);
    doesNotMatch(out, /Search Ohio candidates at the FEC/);
    match(out, /Filings did not load/);
    doesNotMatch(out, /Candidates not in our records yet/);
    doesNotMatch(out, /FEC filings for Ohio did not load/);
  } else {
    match(out, /People who filed FEC Form 2/);
    doesNotMatch(out, /couldn’t load Ohio’s FEC filings/);
  }
});

test("counted pluralizes", () => {
  equal(counted(1, "a", "b"), "a");
  equal(counted(0, "a", "b"), "b");
  equal(counted(2, "a", "b"), "b");
});

test("No election-results copy on /states, /states/ky, /states/oh", async () => {
  const pages = [
    await html(h((await import("../src/app/states/page")).default)),
    await page(() => import("../src/app/states/[state]/page"), { state: "ky" }),
    await page(() => import("../src/app/states/[state]/page"), { state: "oh" }),
  ];
  for (const out of pages) for (const pattern of banned) doesNotMatch(out, pattern);
});

test("Changed files have no blobs or gold", () => {
  for (const file of ["app/globals.css", "components/tv/client/StatesMap.tsx", "components/map/ZoomMap.tsx", "components/map/StatePanel.tsx", "components/GeoExplorer.tsx", "components/tv/client/StatePickers.tsx", "app/states/[state]/StateViews.tsx", "components/tv/RaceCard.tsx", "components/tv/Congress.tsx", "components/tv/Delegation.tsx", "components/tv/client/DelegationFilter.tsx", "lib/delegation-filter.ts"]) {
    const text = source(file);
    doesNotMatch(text, radial);
    doesNotMatch(text, gold);
  }
});

test("Changed files and this test contain no comments", () => {
  const self = readFileSync("test/states-section3.test.ts", "utf8");
  for (const file of [source("app/globals.css"), source("components/tv/client/StatesMap.tsx"), source("components/map/ZoomMap.tsx"), source("components/map/StatePanel.tsx"), source("components/GeoExplorer.tsx"), source("components/tv/client/StatePickers.tsx"), source("app/states/[state]/StateViews.tsx"), source("components/tv/RaceCard.tsx"), source("components/tv/Congress.tsx"), source("components/tv/Delegation.tsx"), source("components/tv/client/DelegationFilter.tsx"), source("lib/delegation-filter.ts"), self]) {
    doesNotMatch(file, blockComment);
    doesNotMatch(file, jsxComment);
    doesNotMatch(file, lintOff);
    doesNotMatch(file, typeOff);
    doesNotMatch(file, lineComment);
  }
});
