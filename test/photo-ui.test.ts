import { deepEqual, doesNotMatch, match, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import React, { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { IncomingList } from "../src/components/tv/Congress";
import { PersonPortrait } from "../src/components/tv/PersonPortrait";
import { RaceGuide } from "../src/app/races/[raceId]/RaceViews";
import SourcesPage from "../src/app/sources/Sources";
import { FederalState } from "../src/app/states/[state]/StateViews";
import OfficeholdersPage from "../src/app/officeholders/Officeholders";
import { CandidateProfile } from "../src/app/candidates/[candidateId]/CandidateProfile";
import { FederalRaceRow } from "../src/components/tv/RaceCard";
import { allRaces, loadPerson, type FederalRecords } from "../src/lib/view";
import { stateConfig, type FederalStateConfig } from "../src/lib/model";
import { incomingFor } from "../src/lib/officials";
import { incomingPhotoKey, photoCredits, photoForIncomingSeat } from "../src/lib/photos";

Object.assign(globalThis, { React });

const banned = ["candidate-photos.json", "photo-reviews.json", "ky-photos.json", "@/lib/photos", "./photos", "../photos", "../../lib/photos"];

function clientFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).flatMap((file) => {
    if (!/\.(tsx?|jsx?)$/.test(file)) return [];
    const path = join(dir, file);
    const text = readFileSync(path, "utf8");
    return text.includes("\"use client\"") || path.includes("/client/") ? [path] : [];
  });
}

function nestedAnchors(markup: string): boolean {
  let depth = 0;
  for (const token of markup.match(/<\/?a\b[^>]*>/g) ?? []) {
    if (token.startsWith("</")) depth -= 1;
    else depth += 1;
    if (depth > 1) return true;
  }
  return false;
}

function figureInPhrasing(markup: string): boolean {
  const stack: string[] = [];
  for (const token of markup.match(/<\/?[a-zA-Z][^>]*>/g) ?? []) {
    const close = token.startsWith("</");
    const name = token.replace(/<\/?/, "").split(/[\s>]/)[0].toLowerCase();
    if (close) {
      const at = stack.lastIndexOf(name);
      if (at >= 0) stack.length = at;
      continue;
    }
    if (token.endsWith("/>")) continue;
    if (name === "figure" && stack.some((item) => item === "p" || item === "span")) return true;
    if (!["img", "br", "hr", "input", "meta", "link"].includes(name)) stack.push(name);
  }
  return false;
}

test("client files do not import the photo store", () => {
  const hits = clientFiles("src").flatMap((path) => {
    const text = readFileSync(path, "utf8");
    return banned.filter((item) => text.includes(item)).map((item) => `${path} ${item}`);
  });
  deepEqual(hits, []);
});

test("server runtime code does not read public photos from disk", () => {
  const hits = readdirSync("src", { recursive: true, encoding: "utf8" }).flatMap((file) => {
    if (!/\.(tsx?|jsx?)$/.test(file)) return [];
    const path = join("src", file);
    const text = readFileSync(path, "utf8");
    return /public\/photos|photos\/people/.test(text) && /readFileSync|from ["']node:fs["']|from ["']fs["']/.test(text) ? [path] : [];
  });
  deepEqual(hits, []);
});

test("PersonPortrait renders photo, monogram, full image, and CC credit", () => {
  const photo = { src: "/photos/full.webp", small: "/photos/sm.webp", credit: "Jane Doe, CC BY-SA 4.0, via Wikimedia Commons", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/", sourceUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg", changes: "Cropped and resized" };
  const compact = renderToStaticMarkup(h(PersonPortrait, { name: "Jane Doe", photo, width: 64, height: 80, credit: true }));
  match(compact, /src="\/photos\/sm.webp"/);
  match(compact, /width="64"/);
  match(compact, /height="80"/);
  match(compact, /Cropped and resized/);
  match(compact, /href="\/sources#credits"/);
  doesNotMatch(compact, /commons\.wikimedia\.org/);
  match(compact, /<figure/);
  const full = renderToStaticMarkup(h(PersonPortrait, { name: "Jane Doe", photo, width: 148, height: 185, preferFull: true }));
  match(full, /src="\/photos\/full.webp"/);
  match(full, /width="148"/);
  match(full, /height="185"/);
  doesNotMatch(full, /<figure/);
  const mono = renderToStaticMarkup(h(PersonPortrait, { name: "Jane Doe", photo: null, width: 148, height: 185 }));
  match(mono, /noimg/);
  match(mono, /JD/);
  match(mono, /width:148/);
  match(mono, /height:185/);
  match(mono, /font-size:41/);
  doesNotMatch(mono, /<img/);
});

test("head-to-head race cards have no nested anchors", async () => {
  for (const raceId of ["2026-senate-KY", "2026-house-KY-01", "2026-house-KY-04", "2026-house-KY-06"]) {
    const race = allRaces().find((row) => row.raceId === raceId);
    ok(race, raceId);
    const markup = renderToStaticMarkup(await RaceGuide({ race: race! }));
    equalNested(markup, raceId);
    match(markup, /width="148"/);
    match(markup, /height="185"/);
  }
});

function equalNested(markup: string, label: string) {
  ok(!nestedAnchors(markup), label);
  ok(!figureInPhrasing(markup), label);
}

test("state pages keep portrait markup valid", async () => {
  const markup = renderToStaticMarkup(await FederalState({ state: stateConfig("NY") as FederalStateConfig }));
  ok(!figureInPhrasing(markup));
  ok(!nestedAnchors(markup));
  match(markup, /ppic/);
});

test("state district rows render a filer portrait without invalid markup", async () => {
  const records: FederalRecords = {
    status: "ok",
    refreshedAt: null,
    races: [{
      raceId: "2026-house-NY-01",
      office: "house",
      district: "01",
      title: "U.S. House District 1, New York",
      sourceUrl: null,
      empty: false,
      candidates: [{ id: "H6NY00001", name: "Jane Marie Filer", party: "Democratic Party", writeIn: false, fecUrl: "https://www.fec.gov/data/candidate/H6NY00001/", photo: null }],
    }],
  };
  const markup = renderToStaticMarkup(await FederalState({ state: stateConfig("NY") as FederalStateConfig, records }));
  match(markup, /Jane Marie Filer/);
  match(markup, /ppic/);
  match(markup, /width:48px/);
  match(markup, /height:60px/);
  ok(!figureInPhrasing(markup));
  ok(!nestedAnchors(markup));
});

test("officeholders, candidate profiles, and federal race rows keep portrait fallbacks", async () => {
  const officeholders = renderToStaticMarkup(h(OfficeholdersPage));
  match(officeholders, /Kathy Hochul/);
  match(officeholders, /ppic/);
  ok(!figureInPhrasing(officeholders));
  ok(!nestedAnchors(officeholders));
  const person = loadPerson("S6KY00286");
  ok(person);
  const profile = renderToStaticMarkup(await CandidateProfile({ person: person! }));
  match(profile, /Portrait of Andy Barr/);
  match(profile, /width="400"/);
  match(profile, /height="500"/);
  const row = renderToStaticMarkup(h(FederalRaceRow, { race: { raceId: "2026-house-NY-01", office: "house", district: "01", title: "U.S. House District 1, New York", sourceUrl: null, empty: false, candidates: [{ id: "H6NY00001", name: "Jane Marie Filer", party: "Democratic Party", writeIn: false, fecUrl: null, photo: null }] } }));
  match(row, /Jane Marie Filer/);
  match(row, /JF/);
  match(row, /noimg/);
});

test("sources page links CC licenses and shows crop notes", async () => {
  const markup = renderToStaticMarkup(await SourcesPage());
  match(markup, /Cropped and resized/);
  match(markup, /creativecommons.org\/licenses/);
  match(markup, /Official portraits of members of Congress/);
  match(markup, /Andy Beshear, Governor/);
  match(markup, /Our cropped versions of CC BY-SA photos are available under the same license as the original/);
  const cc = photoCredits().find((row) => row.license.startsWith("CC") && row.licenseUrl);
  ok(cc?.changes);
  ok(cc?.licenseUrl);
  match(markup, /href="\/sources#credits"|id="credits"/);
});

test("search and compare keep initials fallbacks", () => {
  match(readFileSync("src/app/search/Search.tsx", "utf8"), /initials\(entry\.t\)/);
  match(readFileSync("src/components/ui.tsx", "utf8"), /initials\(person\.name\)/);
  match(readFileSync("src/app/races/\[raceId\]\/compare\/Comparison.tsx", "utf8"), /Face person=\{person\}/);
});

test("incoming Congress list shows portraits, monograms, and pending seats", () => {
  const alaska = incomingFor("AK");
  const iowa = incomingFor("IA");
  const louisiana = incomingFor("LA");
  const namedPhoto = [...alaska.senators, ...alaska.representatives].find((seat) => seat.name && photoForIncomingSeat(seat));
  const namedMono = [...iowa.senators, ...iowa.representatives, ...alaska.representatives].find((seat) => seat.name && !photoForIncomingSeat(seat));
  const pending = louisiana.representatives.find((seat) => seat.status === "pending");
  ok(namedPhoto?.name);
  ok(namedMono?.name);
  ok(pending);
  const photoMarkup = renderToStaticMarkup(IncomingList({ delegation: alaska, stateName: "Alaska" }));
  match(photoMarkup, new RegExp(namedPhoto!.name!));
  match(photoMarkup, /ppic/);
  match(photoMarkup, /width:64/);
  const monoMarkup = renderToStaticMarkup(IncomingList({ delegation: namedMono && iowa.senators.concat(iowa.representatives).includes(namedMono) ? iowa : alaska, stateName: "State" }));
  match(monoMarkup, new RegExp(namedMono!.name!));
  match(monoMarkup, /noimg/);
  const pendingMarkup = renderToStaticMarkup(IncomingList({ delegation: louisiana, stateName: "Louisiana" }));
  match(pendingMarkup, /Result pending/);
  match(pendingMarkup, /U.S. Representative, District 5/);
  const pendingBlock = pendingMarkup.slice(pendingMarkup.indexOf("Result pending"));
  doesNotMatch(pendingBlock, /Portrait of/);
  equalPending(pendingMarkup, pending!);
  ok(incomingPhotoKey({ state: "LA", office: "house", district: 5, senateClass: null }).startsWith("inc120-"));
});

function equalPending(markup: string, seat: { district: number | null }) {
  const label = `U.S. Representative, District ${seat.district}`;
  const at = markup.indexOf(label);
  ok(at >= 0);
  const slice = markup.slice(Math.max(0, at - 180), at + 80);
  doesNotMatch(slice, /<img /);
  doesNotMatch(slice, /class="ini"/);
}
