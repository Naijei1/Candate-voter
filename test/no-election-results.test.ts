import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import React, { type ReactNode } from "react";

Object.assign(globalThis, { React });
import { renderToPipeableStream } from "react-dom/server";
import { HERO_VIDEO_VERSION, HERO_OG_IMAGE, versioned } from "@/lib/hero-version";
import { heroPoster, smallHeroPoster, heroPosterSet, heroWebm, heroMp4 } from "@/lib/client-core";
import { racesToWatch, zipRaceIndex, visibleNews } from "@/lib/view";
import snapshot from "../data/ky-news-snapshot.json";
import resultHeadlines from "../data/ky-result-headlines.json";

type PageProps = { params: Promise<object>; searchParams: Promise<object> };
type PageModule = { default: (props: PageProps) => ReactNode | Promise<ReactNode> };

function html(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let out = "";
    const sink = new Writable({ write(chunk, _enc, done) { out += chunk.toString(); done(); } });
    sink.on("finish", () => resolve(out));
    const stream = renderToPipeableStream(node, { onAllReady() { stream.pipe(sink); }, onError: reject });
  });
}

async function page(load: () => Promise<unknown>, params: object = {}, searchParams: object = {}): Promise<string> {
  const { default: Page } = (await load()) as PageModule;
  return html(await Page({ params: Promise.resolve(params), searchParams: Promise.resolve(searchParams) }));
}

const pages: Array<[string, () => Promise<unknown>, object?, object?]> = [
  ["/", () => import("@/app/page")],
  ["/races", () => import("@/app/races/page")],
  ["/candidates", () => import("@/app/candidates/page")],
  ["/candidates/S6KY00286", () => import("@/app/candidates/[candidateId]/page"), { candidateId: "S6KY00286" }],
  ["/candidates/H6KY04171", () => import("@/app/candidates/[candidateId]/page"), { candidateId: "H6KY04171" }],
  ["/races/2026-senate-KY", () => import("@/app/races/[raceId]/page"), { raceId: "2026-senate-KY" }],
  ["/races/2026-house-KY-04", () => import("@/app/races/[raceId]/page"), { raceId: "2026-house-KY-04" }],
  ["/races/2026-house-KY-06", () => import("@/app/races/[raceId]/page"), { raceId: "2026-house-KY-06" }],
  ["/races/2026-senate-KY/compare", () => import("@/app/races/[raceId]/compare/page"), { raceId: "2026-senate-KY" }],
  ["/compare", () => import("@/app/compare/page")],
  ["/states/ky", () => import("@/app/states/[state]/page"), { state: "ky" }],
  ["/states/oh", () => import("@/app/states/[state]/page"), { state: "oh" }],
  ["/officeholders", () => import("@/app/officeholders/page")],
  ["/ask", () => import("@/app/ask/page")],
  ["/news", () => import("@/app/news/page")],
  ["/races/2026-house-KY-06?tab=news", () => import("@/app/races/[raceId]/page"), { raceId: "2026-house-KY-06" }, { tab: "news" }],
  ["/candidates/H6KY06184", () => import("@/app/candidates/[candidateId]/page"), { candidateId: "H6KY06184" }],
];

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

describe("hero video cache-bust", () => {
  it("uses one shared version", () => {
    assert.equal(HERO_VIDEO_VERSION, "2");
    assert.equal(versioned("/x"), "/x?v=2");
  });

  it("versions poster, srcSet, video sources and OG image", () => {
    for (const url of [heroPoster, smallHeroPoster, heroWebm, heroMp4]) assert.match(url, /\?v=2$/);
    assert.match(heroPoster, /\/video\/vote-hero-poster\.webp\?v=2$/);
    assert.match(smallHeroPoster, /\/video\/vote-hero-poster-800\.webp\?v=2$/);
    assert.match(heroWebm, /\/video\/vote-hero\.webm\?v=2$/);
    assert.match(heroMp4, /\/video\/vote-hero\.mp4\?v=2$/);
    assert.equal(heroPosterSet, `${smallHeroPoster} 800w, ${heroPoster} 1600w`);
    assert.equal(HERO_OG_IMAGE, "/video/vote-hero.jpg?v=2");
  });

  it("wires the versioned URLs into HeroFilm and layout metadata", () => {
    const film = readFileSync("src/components/tv/client/home/ElectionMap.tsx", "utf8");
    assert.match(film, /<source src=\{heroWebm\} type="video\/webm" \/>/);
    assert.match(film, /<source src=\{heroMp4\} type="video\/mp4" \/>/);
    assert.doesNotMatch(film, /"\/video\/vote-hero/);
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    assert.equal(layout.match(/HERO_OG_IMAGE/g)?.length, 3);
    assert.doesNotMatch(layout, /"\/video\/vote-hero\.jpg"/);
  });

  it("renders a versioned preload and poster on the homepage", async () => {
    const home = await page(() => import("@/app/page"));
    assert.match(home, /rel="preload"[^>]*imageSrcSet="[^"]*vote-hero-poster-800\.webp\?v=2 800w, [^"]*vote-hero-poster\.webp\?v=2 1600w"/);
    assert.match(home, /class="hero-poster" src="[^"]*vote-hero-poster\.webp\?v=2"/);
    assert.doesNotMatch(home, /vote-hero-poster(-800)?\.webp(?!\?v=2)/);
  });
});

describe("no election results in the UI", () => {
  for (const [path, load, params, searchParams] of pages) {
    it(`${path} shows no result copy`, async () => {
      const out = await page(load, params, searchParams);
      const skip = path.startsWith("/states/") ? ["members-elect", "Incoming Congress", "Certified results"] : [];
      for (const pattern of banned) if (!skip.some((source) => pattern.source.includes(source))) assert.doesNotMatch(out, pattern, `${path} matched ${pattern}`);
    });
  }

  it("bans election-result winner phrases and allows award headlines", () => {
    const hits = (text: string) => banned.some(pattern => pattern.test(text));
    for (const phrase of ["Guthrie Announces Winners of 2026 Congressional App Challenge", "2026 winners of the Congressional App Challenge"]) {
      assert.equal(hits(phrase), false, phrase);
    }
    for (const phrase of ["plus 2026 winners", "election winner", "winner of the 2026 Senate race", "Winner: Jane Doe", "declared the winner", ">Winner<", 'class="winner"', "winner of Kentucky's Senate race", "winner in the KY-06 race", "Republican winner", "Kentucky winners"]) {
      assert.equal(hits(phrase), true, phrase);
    }
  });

  it("races to watch reasons are neutral seat facts", () => {
    const cards = racesToWatch();
    assert.ok(cards.length > 0);
    for (const card of cards) {
      assert.match(card.reason, /^(No incumbent on the ballot\.|.+ is on the ballot\.) Candidates raised /);
      for (const pattern of banned) assert.doesNotMatch(card.reason, pattern);
      for (const person of card.pair) assert.equal("won" in person, false);
    }
  });

  it("zip race index carries no winner flags", () => {
    for (const race of Object.values(zipRaceIndex())) {
      for (const person of race.people) assert.equal("won" in person, false);
    }
  });

  it("keeps candidate information on the homepage and race pages", async () => {
    const home = await page(() => import("@/app/page"));
    assert.match(home, /Races to watch/);
    assert.match(home, /Every U.S. Senate seat on the 2026 ballot/);
    assert.match(home, /href="\/races\/2026-senate-OH"/);
    const senate = await page(() => import("@/app/races/[raceId]/page"), { raceId: "2026-senate-KY" });
    assert.match(senate, /No incumbent on the ballot\./);
    assert.match(senate, /Andy Barr/);
  });

  it("filters election-result headlines from the snapshot and news UI", async () => {
    const resultCopy = /\bwins?\b|\bdefeat|\bvictory\b|re-elected|concede/i;
    const titles = resultHeadlines.items.map(item => item.title);
    assert.equal(titles.length, 5);
    for (const title of titles) assert.ok(snapshot.some(item => item.title === title), title);
    const shown = visibleNews(snapshot, { visible: false });
    for (const title of titles) assert.equal(shown.some(item => item.title === title), false, title);
    const surfaces = await Promise.all([
      page(() => import("@/app/page")),
      page(() => import("@/app/news/page")),
      page(() => import("@/app/races/[raceId]/page"), { raceId: "2026-house-KY-06" }, { tab: "news" }),
      page(() => import("@/app/candidates/[candidateId]/page"), { candidateId: "H6KY06184" }),
    ]);
    for (const out of surfaces) {
      assert.doesNotMatch(out, resultCopy);
      for (const title of titles) {
        assert.equal(out.includes(title), false, title);
        assert.equal(out.includes(title.replace(/^Commentary:\s*/i, "")), false, title);
      }
    }
  });
});
