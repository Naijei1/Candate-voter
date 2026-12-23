import { doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import test from "node:test";
import React, { type ReactNode } from "react";
import { renderToPipeableStream } from "react-dom/server";
import { ActionCard, StageBadge } from "../src/components/tv/client/affects/ActionCard";
import { Coverage } from "../src/components/tv/client/affects/Coverage";
import { keptLookupMessage, LocationForm, locationMessage } from "../src/components/tv/client/affects/LocationForm";
import { censusAddressPlaces, censusZipPlaces, clearAffectsZipCache } from "../src/lib/affects/census";
import { resolveAffectsPlace } from "../src/lib/affects/actions";
import { linkAffectsPlace } from "../src/lib/affects/links";
import { buildAffectsActions, houseVoters, stageOf } from "../src/lib/affects/laws";
import { rankActions } from "../src/lib/affects/rank";
import { clearAffects, readAffects, writeAffects } from "../src/lib/affects/storage";
import type { Action, AffectsPlace, Household, NotesFile } from "../src/lib/affects/types";
import notesFile from "../data/affects-me-notes.json";
import profiles from "../data/ky-profiles.json";

Object.assign(globalThis, { React });

type PageProps = { params: Promise<object>; searchParams: Promise<object> };
type PageModule = { default: (props: PageProps) => ReactNode | Promise<ReactNode> };

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({
      write(chunk, _enc, done) {
        out += chunk.toString();
        done();
      },
    });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>): Promise<string> {
  const { default: Page } = (await load()) as PageModule;
  return html(await Page({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
}

const notes = notesFile as NotesFile;
const bills = ["S. 2403", "S. 32", "S. 307", "S. 629", "S. 2", "S. 284", "S. 1071", "S. 356", "S.J.Res. 80", "H.J.Res. 131"];
const blockComment = new RegExp("/" + "\\*");
const jsxComment = new RegExp("\\{" + "/\\*");
const lintOff = new RegExp("eslint" + "-disable");
const typeOff = new RegExp("@ts" + "-ignore");
const lineComment = new RegExp("(^|[^:])//\\s", "m");
const radial = new RegExp("radial" + "-gradient");
const metal = new RegExp("go" + "ld|#d4" + "af37|#ff" + "d700|#c9" + "a227", "i");
const banned = [/>\s*Winners?\s*</, /See official results/, /Who won/, /\bthe\s+winner\s+is\b/i];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function feature(attrs: Record<string, string>) {
  return { attributes: attrs };
}

const zip42025 = {
  zcta: { features: [{ attributes: { ZCTA5: "42025", INTPTLAT: "+36.85", INTPTLON: "-88.33" }, geometry: { rings: [[[-88.3, 36.8], [-88.3, 36.9], [-88.4, 36.9], [-88.3, 36.8]]] } }] },
  state: { features: [{ attributes: { STATE: "21", STUSAB: "KY" } }] },
  82: { features: ["Trigg County", "Calloway County", "Lyon County", "Graves County", "Marshall County"].map((name, i) => feature({ NAME: name, BASENAME: name.replace(" County", ""), GEOID: `2100${i}`, STATE: "21" })) },
  28: { features: ["Hardin city", "Benton city", "Calvert City city"].map((name, i) => feature({ NAME: name, BASENAME: name.replace(" city", ""), GEOID: `2110${i}`, STATE: "21" })) },
  14: { features: ["Marshall County School District"].map((name) => feature({ NAME: name, BASENAME: name, GEOID: "2103810", STATE: "21" })) },
  56: { features: ["1", "2"].map((n) => feature({ NAME: `State Senate District ${n}`, BASENAME: n, GEOID: `2100${n}`, STATE: "21" })) },
  58: { features: ["2", "5", "6"].map((n) => feature({ NAME: `State House District ${n}`, BASENAME: n, GEOID: `2100${n}`, STATE: "21" })) },
  54: { features: [feature({ NAME: "Congressional District 1", BASENAME: "1", GEOID: "2101", STATE: "21" })] },
};

function stubZip(overrides: Record<string, unknown> = {}, zip = "42025"): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("ZCTA5")) return jsonResponse(overrides.zcta ?? zip42025.zcta);
    if (url.includes("/80/query")) return jsonResponse(overrides.state ?? zip42025.state);
    for (const layer of ["82", "28", "14", "56", "58", "54"]) {
      if (url.includes(`/${layer}/query`)) {
        const hit = overrides[layer];
        if (hit === "fail") return jsonResponse({ error: true }, 500);
        return jsonResponse(hit ?? zip42025[layer as "82"]);
      }
    }
    throw new Error(`unexpected ${url} ${zip}`);
  }) as typeof fetch;
}

function bentonAddress() {
  return {
    result: {
      addressMatches: [
        {
          geographies: {
            States: [{ NAME: "Kentucky", BASENAME: "Kentucky", GEOID: "21", STATE: "21" }],
            Counties: [{ NAME: "Marshall County", BASENAME: "Marshall", GEOID: "21157", STATE: "21" }],
            "Incorporated Places": [{ NAME: "Benton city", BASENAME: "Benton", GEOID: "2105824", STATE: "21" }],
            "Unified School Districts": [{ NAME: "Marshall County School District", BASENAME: "Marshall County School District", GEOID: "2103810", STATE: "21" }],
            "2026 State Legislative Districts - Upper": [{ NAME: "State Senate District 2", BASENAME: "2", GEOID: "21002", STATE: "21" }],
            "2026 State Legislative Districts - Lower": [{ NAME: "State House District 6", BASENAME: "6", GEOID: "21006", STATE: "21" }],
            "120th Congressional Districts": [{ NAME: "Congressional District 1", BASENAME: "1", GEOID: "2101", STATE: "21" }],
          },
        },
      ],
    },
  };
}

test("affects page heading, frames and missing homepage leftovers", async () => {
  const markup = await page(() => import("../src/app/affects-me/page"));
  match(markup, /<h1[^>]*>What affects you<\/h1>/);
  equal(markup.match(/<h1[\s>]/g)?.length, 1);
  match(markup, /detail-page/);
  match(markup, /aff-form/);
  ok((markup.match(/class="frame/g) ?? []).length >= 3);
  doesNotMatch(markup, /Recent filings/);
  doesNotMatch(markup, /My watchlist/);
});

test("level chips show honest counts", async () => {
  const markup = await page(() => import("../src/app/affects-me/page"));
  match(markup, /All/);
  match(markup, /Local/);
  match(markup, /State/);
  match(markup, /Federal/);
  match(markup, />10</);
  match(markup, />0</);
});

test("all 10 bills render once", async () => {
  const markup = await page(() => import("../src/app/affects-me/page"));
  for (const bill of bills) equal((markup.match(new RegExp(bill.replaceAll(".", "\\.") + "(?![0-9])", "g")) ?? []).length, 1, bill);
});

test("household menus, privacy copy and delete render without native select", async () => {
  const markup = await page(() => import("../src/app/affects-me/page"));
  equal(markup.match(/role="combobox"/g)?.length, 5);
  match(markup, /Household details stay in this browser/);
  match(markup, /Delete my details/);
  doesNotMatch(markup, /<select/);
  const sources = [
    "src/components/tv/client/affects/AffectsClient.tsx",
    "src/components/tv/client/affects/HouseholdForm.tsx",
    "src/components/tv/client/affects/LocationForm.tsx",
    "src/components/tv/client/affects/ActionCard.tsx",
    "src/components/tv/client/affects/Coverage.tsx",
  ].map((path) => readFileSync(path, "utf8")).join("\n");
  doesNotMatch(sources, /<select/);
});

test("coverage copy is on the page", async () => {
  const markup = await page(() => import("../src/app/affects-me/page"));
  match(markup, /We do not have ordinances, resolutions, budgets or school board decisions yet/);
  match(markup, /Add your ZIP code to see official links for your area/);
  match(markup, /Add your ZIP code to see state records for your area/);
  match(markup, /We do not have pending bills, executive orders or agency rules yet/);
  doesNotMatch(markup, /We do not have Kentucky bills, laws or regulations yet/);
  const kentucky = await html(React.createElement(Coverage, { place: keptPlace, level: "all" }));
  match(kentucky, /We do not have Kentucky bills, laws or regulations yet/);
  match(kentucky, /Kentucky General Assembly/);
});

test("stageOf stays passed without a quoted effective date", () => {
  equal(stageOf({ signed: "2026-07-12", checkedOn: "2026-11-22" }), "passed");
  equal(stageOf({ signed: "2026-10-15", effective: { quote: "on or after the date of enactment", date: "2026-10-15" }, checkedOn: "2026-11-22" }), "effect");
  equal(stageOf({ signed: "2026-10-15", effective: { quote: "later", date: "2027-01-01" }, checkedOn: "2026-11-22" }), "passed");
});

test("StageBadge renders all four labels", async () => {
  for (const stage of ["proposed", "review", "passed", "effect"] as const) {
    const markup = await html(React.createElement(StageBadge, { stage }));
    match(markup, new RegExp(stage === "review" ? "Under review" : stage === "effect" ? "In effect" : stage === "passed" ? "Passed" : "Proposed"));
  }
});

test("fictional proposed item shows next step and estimate only with assumptions", async () => {
  const base: Action = {
    id: "demo",
    level: "federal",
    stage: "proposed",
    stageDate: "2026-12-01",
    title: "Sample proposal",
    officialTitle: "Sample proposal",
    bill: "H.R. 1",
    tags: [],
    effects: [],
    rows: [],
    missing: ["effective date"],
    votes: {},
    sources: [],
    noted: true,
    next: { text: "Comments close soon.", date: "2026-12-15" },
    estimate: { text: "About $10.", assumptions: [] },
  };
  const hidden = await html(React.createElement(ActionCard, { action: base, household: {}, place: null }));
  match(hidden, /Comments close soon/);
  doesNotMatch(hidden, /Estimate, not your actual cost/);
  const shown = await html(React.createElement(ActionCard, { action: { ...base, estimate: { text: "About $10.", assumptions: ["One acre"] } }, household: {}, place: null }));
  match(shown, /Estimate, not your actual cost/);
  match(shown, /One acre/);
});

test("unsupported fields stay off the analysis list", async () => {
  const action = buildAffectsActions().find((row) => row.bill === "S. 32");
  ok(action);
  const markup = await html(React.createElement(ActionCard, { action: action!, household: {}, place: null }));
  doesNotMatch(markup, /Who qualifies/);
  match(markup, /Not in our record:/);
  match(markup, /effective date/);
});

test("notes match bills and every claim is complete", () => {
  const keys = new Set(buildAffectsActions().map((row) => `${row.bill}`));
  for (const note of notes.notes) {
    ok(keys.has(note.bill), note.bill);
    const claims = [note.answer, note.why, note.changes, note.who, note.effective, note.costs, note.eligible, note.exempt, note.todo, ...(note.effects ?? [])].filter(Boolean) as Array<{ text: string; quote: string; section: string }>;
    for (const claim of claims) {
      ok(claim.text && claim.quote && claim.section, note.bill);
    }
  }
});

test("claim numbers appear in quotes and effects hedge", () => {
  for (const note of notes.notes) {
    const claims = [note.answer, note.why, note.changes, note.who, note.effective, note.costs, note.eligible, note.exempt, note.todo].filter(Boolean) as Array<{ text: string; quote: string }>;
    for (const claim of claims) {
      for (const num of claim.text.match(/\d[\d,]*/g) ?? []) ok(claim.quote.includes(num) || claim.quote.replace(/,/g, "").includes(num.replace(/,/g, "")), `${note.bill} ${num}`);
    }
    for (const effect of note.effects ?? []) match(effect.text, /\b(may|could|might)\b/);
  }
});

test("houseVoters IDs exist and District 4 is absent", () => {
  const voters = houseVoters();
  equal(voters["4"], undefined);
  for (const id of Object.values(voters)) ok(id in profiles.candidates, id);
  equal(voters["6"], "S6KY00286");
});

test("ranking prefers a matching detail and never drops a law", () => {
  const actions = buildAffectsActions();
  const ranked = rankActions(actions, { work: "farming" });
  equal(ranked.length, actions.length);
  equal(ranked[0]?.bill, "S. 629");
  const dates = rankActions(actions, {}).map((row) => row.stageDate);
  const sorted = [...dates].sort((a, b) => b.localeCompare(a));
  ok(dates[0]! >= dates[dates.length - 1]!);
  ok(sorted[0]);
});

test("stubbed 42025 returns split ZIP areas", async () => {
  clearAffectsZipCache();
  const place = await censusZipPlaces("42025", stubZip());
  ok(place);
  equal(place!.precision, "zip");
  equal(place!.areas.county.length, 5);
  equal(place!.areas.city.length, 3);
  equal(place!.areas.stateSenate.length, 2);
  equal(place!.areas.stateHouse.length, 3);
});

test("stubbed Benton address returns one of each area", async () => {
  const fetchImpl = (async () => jsonResponse(bentonAddress())) as typeof fetch;
  const result = await censusAddressPlaces("100 Main Street", "42025", fetchImpl);
  equal(result.ok, true);
  if (!result.ok) return;
  equal(result.place.precision, "address");
  equal(result.place.areas.city[0]?.name, "Benton city");
  equal(result.place.areas.county[0]?.name, "Marshall County");
  equal(result.place.areas.school[0]?.name, "Marshall County School District");
  equal(result.place.areas.stateSenate[0]?.number, "2");
  equal(result.place.areas.stateHouse[0]?.number, "6");
});

test("lookup failures return the planned results", async () => {
  clearAffectsZipCache();
  equal(await censusZipPlaces("00000", stubZip({ zcta: { features: [] } }, "00000")), null);
  const ambiguous = (async () =>
    jsonResponse({
      result: {
        addressMatches: [
          bentonAddress().result.addressMatches[0],
          { geographies: { ...bentonAddress().result.addressMatches[0]!.geographies, Counties: [{ NAME: "Graves County", BASENAME: "Graves", GEOID: "21083", STATE: "21" }] } },
        ],
      },
    })) as typeof fetch;
  equal((await censusAddressPlaces("Main", "42025", ambiguous)).ok, false);
  const timeoutFetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
    })) as typeof fetch;
  await censusZipPlaces("42025", timeoutFetch, Date.now(), 20).then(
    () => {
      throw new Error("expected timeout");
    },
    (error: unknown) => ok(error instanceof Error),
  );
  clearAffectsZipCache();
  const partial = await censusZipPlaces("42025", stubZip({ 82: "fail" }));
  ok(partial?.missing.includes("county"));
});

test("official links attach only to exact single matches", async () => {
  const place: AffectsPlace = {
    zip: "42025",
    state: "KY",
    precision: "address",
    missing: [],
    areas: {
      county: [{ id: "21157", name: "Marshall County" }],
      city: [{ id: "2105824", name: "Benton city" }],
      school: [{ id: "2103810", name: "Marshall County School District" }],
      stateSenate: [{ id: "21002", name: "State Senate District 2", number: "2" }],
      stateHouse: [{ id: "21006", name: "State House District 6", number: "6" }],
      congress: [{ id: "2101", name: "Congressional District 1", number: "1" }],
    },
  };
  const linked = await linkAffectsPlace(place);
  match(linked.areas.county[0]?.href ?? "", /marshallcounty/);
  match(linked.areas.city[0]?.href ?? "", /cityofbenton/);
  match(linked.areas.school[0]?.href ?? "", /marshall\.k12/);
  const split = await linkAffectsPlace({ ...place, areas: { ...place.areas, city: [{ id: "1", name: "Benton city" }, { id: "2", name: "Hardin city" }] } });
  equal(split.areas.city[0]?.href, undefined);
});

test("storage round-trips, ignores bad data and clears only tv-affects", () => {
  const memory = new Map<string, string>([["tv-place", "keep"]]);
  const store = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  };
  writeAffects({ place: null, household: { work: "farming" } }, store);
  equal(readAffects(Date.now(), store)?.household.work, "farming");
  store.setItem("tv-affects", "{");
  equal(readAffects(Date.now(), store), null);
  writeAffects({ place: null, household: { work: "farming" }, t: Date.now() - 91 * 864e5 }, store);
  equal(readAffects(Date.now(), store), null);
  writeAffects({ place: null, household: { work: "farming" } }, store);
  clearAffects(store);
  equal(store.getItem("tv-affects"), null);
  equal(store.getItem("tv-place"), "keep");
});

test("saved shape and server action omit street and household", () => {
  const storage = readFileSync("src/lib/affects/storage.ts", "utf8");
  doesNotMatch(storage, /street/);
  const action = readFileSync("src/lib/affects/actions.ts", "utf8");
  match(action, /input: \{ zip: string; street\?: string \}/);
  doesNotMatch(action, /household/);
});

test("new files have no comments, radial blobs or yellow metal", () => {
  const files = [
    "src/lib/affects/types.ts",
    "src/lib/affects/rank.ts",
    "src/lib/affects/storage.ts",
    "src/lib/affects/census.ts",
    "src/lib/affects/laws.ts",
    "src/lib/affects/actions.ts",
    "src/lib/affects/links.ts",
    "src/app/affects-me/AffectsView.tsx",
    "src/components/tv/client/affects/AffectsClient.tsx",
    "src/components/tv/client/affects/LocationForm.tsx",
    "src/components/tv/client/affects/HouseholdForm.tsx",
    "src/components/tv/client/affects/ActionCard.tsx",
    "src/components/tv/client/affects/Coverage.tsx",
    "scripts/check-affects-notes.mjs",
    "test/affects-me-upgrade.test.ts",
    "src/app/globals.css",
    "data/affects-me-notes.json",
  ];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    doesNotMatch(text, blockComment, file);
    doesNotMatch(text, jsxComment, file);
    doesNotMatch(text, lintOff, file);
    doesNotMatch(text, typeOff, file);
    if (!file.endsWith(".json") && !file.endsWith(".css") && !file.endsWith(".mjs")) doesNotMatch(text, lineComment, file);
    doesNotMatch(text, radial, file);
    doesNotMatch(text, metal, file);
  }
});

test("affects page avoids banned election-results language", async () => {
  const markup = await page(() => import("../src/app/affects-me/page"));
  for (const pattern of banned) doesNotMatch(markup, pattern);
});

test("homepage still renders What affects you and the ZIP finder", async () => {
  const markup = await page(() => import("../src/app/page"));
  match(markup, /What affects you/);
  match(markup, /Find my races/);
});

test("invalid ZIP is rejected before Census", async () => {
  equal((await resolveAffectsPlace({ zip: "42" })).ok, false);
});

test("expired and corrupted storage entries are removed", () => {
  const memory = new Map<string, string>();
  const store = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  };
  store.setItem("tv-affects", "{");
  equal(readAffects(Date.now(), store), null);
  equal(store.getItem("tv-affects"), null);
  writeAffects({ place: null, household: { work: "farming" }, t: Date.now() - 91 * 864e5 }, store);
  equal(readAffects(Date.now(), store), null);
  equal(store.getItem("tv-affects"), null);
});

test("non-Kentucky coverage asks for House votes and does not assume a ballot", async () => {
  const place: AffectsPlace = {
    zip: "37203",
    state: "TN",
    precision: "zip",
    missing: [],
    areas: { county: [{ id: "1", name: "Davidson County" }], city: [], school: [], stateSenate: [], stateHouse: [], congress: [{ id: "4705", name: "Congressional District 5", number: "5" }] },
  };
  const markup = await html(React.createElement(Coverage, { place, level: "all" }));
  match(markup, /Tennessee/);
  match(markup, /Davidson County/);
  match(markup, /We could not confirm an official local link for this area/);
  match(markup, /href="\/states\/tn#local"/);
  doesNotMatch(markup, /Kentucky General Assembly/);
  doesNotMatch(markup, /All local offices in /);
  doesNotMatch(markup, /These official sites are where to look for them/);
  doesNotMatch(markup, /Add your street address to see official links/);
  const ambiguous = await html(React.createElement(Coverage, { place: { ...place, areas: { ...place.areas, county: [{ id: "1", name: "Davidson County" }, { id: "2", name: "Williamson County" }] } }, level: "all" }));
  match(ambiguous, /We could not confirm an official local link for this area/);
  doesNotMatch(ambiguous, /These official sites are where to look for them/);
  match(locationMessage({ ok: true, place }, false), /Federal laws below apply in Tennessee. We do not have House votes for Tennessee here/);
  match(locationMessage({ ok: true, place: { ...place, precision: "address" } }, false), /Federal laws below apply in Tennessee. We do not have House votes for Tennessee here/);
  const form = await html(React.createElement(LocationForm, { zip: "37203", street: "", pending: false, result: { ok: true, place }, onZip() {}, onStreet() {}, onSubmit() {} }));
  match(form, /See who filed in Tennessee/);
  match(form, /href="\/states\/tn"/);
  doesNotMatch(form, /See who is on your ballot/);
  match(form, /placeholder="5-digit ZIP code"/);
  doesNotMatch(form, /placeholder="42025"/);
});

test("address lookup marks absent geography layers as missing", async () => {
  const body = bentonAddress();
  delete (body.result.addressMatches[0]!.geographies as Record<string, unknown>)["Unified School Districts"];
  const fetchImpl = (async () => jsonResponse(body)) as typeof fetch;
  const result = await censusAddressPlaces("100 Main Street", "42025", fetchImpl);
  equal(result.ok, true);
  if (!result.ok) return;
  ok(result.place.missing.includes("school"));
  equal(result.place.areas.school.length, 0);
  match(locationMessage({ ok: true, place: result.place }, false), /Some areas could not be confirmed/);
  doesNotMatch(locationMessage({ ok: true, place: result.place }, false), /Confirmed by street address/);
  const empty = bentonAddress();
  (empty.result.addressMatches[0]!.geographies as Record<string, unknown>)["Unified School Districts"] = [];
  const emptyResult = await censusAddressPlaces("100 Main Street", "42025", (async () => jsonResponse(empty)) as typeof fetch);
  equal(emptyResult.ok, true);
  if (!emptyResult.ok) return;
  ok(emptyResult.place.missing.includes("school"));
  doesNotMatch(locationMessage({ ok: true, place: emptyResult.place }, false), /Confirmed by street address/);
});

test("S. 1071 stays narrow and agency duties stay off reader rows", () => {
  const note = notes.notes.find((row) => row.bill === "S. 1071");
  ok(note);
  equal(note!.reach, "narrow");
  equal(note!.tags.length, 0);
  equal(note!.effects, undefined);
  equal(note!.todo, undefined);
  equal(notes.notes.find((row) => row.bill === "S. 307")?.todo, undefined);
  equal(notes.notes.find((row) => row.bill === "S. 356")?.todo, undefined);
  match(notes.notes.find((row) => row.bill === "S. 2")?.answer.text ?? "", /other than immigration enforcement and customs functions/);
  match(notes.notes.find((row) => row.bill === "S. 2")?.who?.text ?? "", /other than immigration enforcement and customs functions/);
  match(notes.notes.find((row) => row.bill === "S. 2")?.effects?.[0]?.text ?? "", /other than immigration enforcement and customs functions/);
  match(notes.notes.find((row) => row.bill === "S. 307")?.why?.text ?? "", /Inspector General report found/);
  doesNotMatch(JSON.stringify(notes), /tracks and responds/);
  doesNotMatch(JSON.stringify(notes), /Congress found/);
  const farm = notes.notes.find((row) => row.bill === "S. 629");
  match(farm?.answer.quote ?? "", /before the agricultural producer carries out/);
  const signed = Object.values(profiles.candidates).flatMap((person) => person.votes ?? []).find((vote) => vote.bill === "S. 2403");
  equal(notes.notes.find((row) => row.bill === "S. 2403")?.effective?.date, signed?.lawSigned);
  equal(signed?.lawSigned, "2026-10-15");
  equal(buildAffectsActions().find((row) => row.bill === "S. 2403")?.stage, "effect");
});

test("zero House districts do not claim a split ZIP", async () => {
  const action = buildAffectsActions()[0]!;
  const place: AffectsPlace = {
    zip: "42025",
    state: "KY",
    precision: "zip",
    missing: [],
    areas: { county: [], city: [], school: [], stateSenate: [], stateHouse: [], congress: [] },
  };
  const markup = await html(React.createElement(ActionCard, { action, household: {}, place }));
  match(markup, /Could not confirm/);
  doesNotMatch(markup, /more than one House district/);
});

const keptPlace: AffectsPlace = {
  zip: "42025",
  state: "KY",
  precision: "address",
  missing: [],
  areas: {
    county: [{ id: "21157", name: "Marshall County" }],
    city: [{ id: "2105824", name: "Benton city" }],
    school: [{ id: "2103810", name: "Marshall County School District" }],
    stateSenate: [{ id: "21002", name: "State Senate District 2", number: "2" }],
    stateHouse: [{ id: "21006", name: "State House District 6", number: "6" }],
    congress: [{ id: "2101", name: "Congressional District 1", number: "1" }],
  },
};

test("failed lookup after a successful one shows the error and keeps the earlier result", async () => {
  const failed = { ok: false as const, reason: "invalid" as const };
  const markup = await html(
    React.createElement(LocationForm, {
      zip: "42",
      street: "",
      pending: false,
      result: { ok: true, place: keptPlace },
      keptError: keptLookupMessage(failed, "42025"),
      onZip() {},
      onStreet() {},
      onSubmit() {},
    }),
  );
  match(markup, /Enter a 5-digit ZIP code/);
  match(markup, /The results shown below are still for ZIP 42025/);
  match(markup, /Marshall County/);
  match(markup, /Benton city/);
  doesNotMatch(markup, /Confirmed by street address/);
  const client = readFileSync("src/components/tv/client/affects/AffectsClient.tsx", "utf8");
  match(client, /setKeptError\(keptLookupMessage\(next, prev\.place\.zip\)\)/);
  match(client, /keptError=\{keptError\}/);
});

test("a household edit made while a lookup is in flight is preserved", () => {
  const memory = new Map<string, string>();
  const store = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  };
  const householdRef: { current: Household } = { current: { work: "farming" } };
  writeAffects({ place: keptPlace, household: householdRef.current }, store);
  const captured = householdRef.current;
  householdRef.current = { work: "farming", age: "65+" };
  writeAffects({ place: keptPlace, household: householdRef.current }, store);
  equal(readAffects(Date.now(), store)?.household.age, "65+");
  equal(readAffects(Date.now(), store)?.household.work, "farming");
  equal(captured.age, undefined);
  const client = readFileSync("src/components/tv/client/affects/AffectsClient.tsx", "utf8");
  match(client, /persist\(prev, householdRef\.current\)/);
  match(client, /persist\(next, householdRef\.current\)/);
});

test("empty saves are dropped and blocked storage does not throw", () => {
  const memory = new Map<string, string>([["tv-affects", "keep-me"]]);
  const store = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  };
  writeAffects({ place: keptPlace, household: { work: "farming" } }, store);
  writeAffects({ place: null, household: {} }, store);
  equal(store.getItem("tv-affects"), null);
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("blocked");
    },
  });
  try {
    equal(readAffects(), null);
    writeAffects({ place: keptPlace, household: {} });
    clearAffects();
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  }
});

test("privacy and location footer say ZIP and street go to Census", async () => {
  const privacy = await page(() => import("../src/app/privacy/page"));
  match(privacy, /optional Affects Me household details stay in this browser/);
  match(privacy, /your ZIP code and any street address go through our server to the U.S. Census Bureau to match your districts/);
  match(privacy, /We do not save your street address/);
  match(privacy, /Our server may temporarily keep a ZIP code and its matched areas in memory to speed up lookups, without linking them to you/);
  match(privacy, /Your browser saves your ZIP, matched areas, and optional household details for 90 days after your last change/);
  match(privacy, /Household details are never sent to us/);
  doesNotMatch(privacy, /We never save them on our server/);
  doesNotMatch(privacy, /tv-affects/);
  const affects = await page(() => import("../src/app/affects-me/page"));
  match(affects, /Your ZIP code and any street address go through our server to the U.S. Census Bureau to match your districts/);
  match(affects, /We do not save your street address/);
  match(affects, /Our server may temporarily keep a ZIP code and its matched areas in memory to speed up lookups, without linking them to you/);
  match(affects, /Your browser saves your ZIP, matched areas, and optional household details for 90 days after your last change/);
  match(affects, /Household details are never sent to us/);
  doesNotMatch(affects, /We never save them on our server/);
});
