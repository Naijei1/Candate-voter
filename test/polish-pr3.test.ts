import { deepEqual, doesNotMatch, equal, match, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Writable } from "node:stream";
import test from "node:test";
import React, { createElement as h, type ReactNode } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { SiteFooter } from "../src/components/layout";
import { Crumbs } from "../src/components/ui";
import { StateDirectory } from "../src/components/tv/NationalRaces";
import OfficeholdersPage from "../src/app/officeholders/Officeholders";
import { CandidateProfile } from "../src/app/candidates/[candidateId]/CandidateProfile";
import { FederalState } from "../src/app/states/[state]/StateViews";
import { dataFreshness, freshnessLine } from "../src/lib/freshness";
import { dayLabel, enabledStates, stateConfig, type FederalStateConfig } from "../src/lib/model";
import { nationalMoney } from "../src/lib/nationalFinance";
import { CONGRESS_SOURCE, GOVERNORS_AS_OF, allMembers, governors, hasGovernorRecord } from "../src/lib/officials";
import { photoCredits, photoForMember, photoForOffice, portraitFor } from "../src/lib/photos";
import { allRaces, loadPerson, sourceDirectory } from "../src/lib/view";

Object.assign(globalThis, { React });

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>, params: object = {}, search: object = {}): Promise<string> {
  const { default: Page } = (await load()) as { default: (props: { params: Promise<object>; searchParams: Promise<object> }) => ReactNode | Promise<ReactNode> };
  return html(await Page({ params: Promise.resolve(params), searchParams: Promise.resolve(search) }));
}

function clientFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).flatMap((file) => {
    if (!/\.(tsx?|jsx?)$/.test(file)) return [];
    const path = join(dir, file);
    const text = readFileSync(path, "utf8");
    return text.includes("\"use client\"") || path.includes("/client/") ? [path] : [];
  });
}

test("footer dates match dataset metadata", async () => {
  const dates = dataFreshness();
  equal(dates.congress, CONGRESS_SOURCE.retrievedAt.slice(0, 10));
  equal(dates.governors, GOVERNORS_AS_OF);
  equal(dates.money, nationalMoney().through ?? nationalMoney().retrievedAt.slice(0, 10));
  const line = freshnessLine(dates);
  match(line, new RegExp(`Congress checked ${dayLabel(dates.congress)}`));
  match(line, new RegExp(`Governors checked ${dayLabel(dates.governors)}`));
  match(line, new RegExp(`Campaign money through ${dayLabel(dates.money)}`));
  const footer = renderToStaticMarkup(h(SiteFooter));
  match(footer, new RegExp(`dateTime="${dates.congress}"`));
  match(footer, new RegExp(`dateTime="${dates.governors}"`));
  match(footer, new RegExp(`dateTime="${dates.money}"`));
  match(footer, /Congress checked/);
  match(footer, /Governors checked/);
  match(footer, /Campaign money through/);
  doesNotMatch(footer, /Nov 22, 2026/);
  doesNotMatch(footer, /Data last checked/);
});

test("freshness datasets stay out of client files", () => {
  const hits = clientFiles("src").flatMap((path) => {
    const text = readFileSync(path, "utf8");
    return ["@/lib/freshness", "us-congressional-officeholders.json", "us-governors.json", "us-fec-totals.json"].filter((item) => text.includes(item)).map((item) => `${path} ${item}`);
  });
  deepEqual(hits, []);
});

test("every CC-licensed photo used on cards has a full entry on Sources", async () => {
  const { credits } = await sourceDirectory();
  const byKey = new Map(photoCredits().map((row) => [row.key, row]));
  const used = [
    ...governors().flatMap((row) => hasGovernorRecord(row) ? [photoForOffice(`gov-${row.state}`, row.name)] : []),
    ...allMembers().map((member) => photoForMember(member)),
    ...allRaces().flatMap((race) => race.people.map((person) => portraitFor(person.id))),
  ].filter((photo): photo is NonNullable<typeof photo> => Boolean(photo && photo.license.startsWith("CC")));
  ok(used.length > 0);
  for (const photo of used) {
    const credit = [...byKey.values()].find((row) => row.url === photo.sourceUrl && row.license === photo.license);
    ok(credit, photo.sourceUrl);
    ok(credit?.author);
    ok(credit?.license);
    const listed = credits.find((row) => row.url === photo.sourceUrl && row.license === photo.license);
    ok(listed, photo.sourceUrl);
    equal(listed?.author, credit?.author);
  }
  const sources = await page(() => import("../src/app/sources/page"));
  match(sources, /id="credits"/);
  match(sources, /Photo credits/);
});

test("pages that lost card credits still link to photo credits", async () => {
  const officeholders = renderToStaticMarkup(h(OfficeholdersPage));
  match(officeholders, /href="\/sources#credits"/);
  match(officeholders, /Photo credits/);
  doesNotMatch(officeholders, /ppic-credit/);
  match(officeholders, /sm:grid-cols-2/);
  match(officeholders, /lg:grid-cols-3/);
  const ny = renderToStaticMarkup(await FederalState({ state: stateConfig("NY") as FederalStateConfig }));
  match(ny, /href="\/sources#credits"/);
  match(ny, /Photo credits/);
  doesNotMatch(ny, /ppic-credit/);
  const ky = await page(() => import("../src/app/states/[state]/page"), { state: "ky" });
  match(ky, /href="\/sources#credits"/);
  match(ky, /Photo credits/);
  doesNotMatch(ky, /ppic-credit/);
  const person = loadPerson("S6KY00286");
  ok(person?.photo);
  const profile = renderToStaticMarkup(await CandidateProfile({ person: person! }));
  match(profile, /href="\/sources#credits">Photo credits<\/a>/);
  doesNotMatch(profile, /class="credit frame-f"/);
  doesNotMatch(profile, new RegExp(person!.photo!.credit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("StateDirectory still renders all 50 states with the right links", () => {
  const races = renderToStaticMarkup(h(StateDirectory, { to: "races" }));
  const news = renderToStaticMarkup(h(StateDirectory, { to: "news" }));
  const plain = renderToStaticMarkup(h(StateDirectory, {}));
  const states = enabledStates().slice().sort((a, b) => a.name.localeCompare(b.name, "en"));
  equal(states.length, 50);
  equal((races.match(/<li>/g) ?? []).length, 50);
  match(races, /class="state-grid"/);
  match(races, /class="state-cell tap"/);
  for (const state of states) {
    match(races, new RegExp(`href="/states/${state.slug}#races"`));
    match(news, new RegExp(`href="/states/${state.slug}#news"`));
    match(plain, new RegExp(`href="/states/${state.slug}"`));
    match(races, new RegExp(`>${state.name}<`));
    match(races, new RegExp(`${state.houseDistricts} House ${state.houseDistricts === 1 ? "seat" : "seats"}`));
  }
});

test("mobile polish CSS covers composer, taps, ticker, comparison and stage labels", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  match(css, /\.chat--page \.ask-form\{position:sticky;bottom:calc\(64px \+ env\(safe-area-inset-bottom\)\)/);
  match(css, /html\[data-keyboard=open\] \.chat--page \.ask-form\{bottom:0\}/);
  match(css, /@layer components\{@media\(max-width:760px\)\{\.tap\{display:inline-flex;align-items:center;justify-content:center;min-height:44px\}\}\}/);
  match(css, /@media\(min-width:640px\)\{\.crumb-up\{display:none\}\}/);
  const crumbs = readFileSync("src/components/ui.tsx", "utf8");
  match(crumbs, /crumb-up tap sm:hidden/);
  const trail = renderToStaticMarkup(h(Crumbs, { items: [{ href: "/", label: "Home" }, { href: "/states/ky", label: "Federal" }, { label: "U.S. Senate, Kentucky" }] }));
  match(trail, /class="crumb-up tap sm:hidden"/);
  match(trail, /class="hidden flex-wrap items-center gap-1 sm:flex"/);
  match(css, /\.state-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  match(css, /@media\(min-width:640px\)\{\.state-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}\}/);
  match(css, /@media\(min-width:1024px\)\{\.state-grid\{grid-template-columns:repeat\(5,minmax\(0,1fr\)\)\}\}/);
  match(css, /\.tk \.belt-set\[aria-hidden=true\]\{display:none\}/);
  match(css, /\.tk \.belt\{overflow-x:auto;mask-image:none/);
  match(css, /\.stage>span\{white-space:nowrap;overflow-wrap:normal;word-break:normal\}/);
  const compare = readFileSync("src/app/races/[raceId]/compare/Comparison.tsx", "utf8");
  match(compare, /grid grid-cols-2 md:grid-cols-3/);
  match(compare, /col-span-2 md:col-span-1/);
  match(compare, /lastName\(person\.name\)/);
  const chat = readFileSync("src/components/chat.tsx", "utf8");
  match(chat, /className="ask-form /);
});

test("Barr and Booker short values render side by side with last names", async () => {
  const out = await page(() => import("../src/app/races/[raceId]/compare/page"), { raceId: "2026-senate-KY" });
  match(out, /grid grid-cols-2 md:grid-cols-3/);
  match(out, /Barr/);
  match(out, /Booker/);
  match(out, /Raised/);
  match(out, /Cash on hand/);
});
