import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { brand } from "../src/content/brand";
import { groupInitials } from "../src/components/site/FeedCard";
import { seatLabel } from "../src/components/site/CandidateCard";
import { shortMoney } from "../src/components/site/MoneyCharts";
import { NAV_LINKS } from "../src/components/site/HeaderFrame";
import { compareBasis, REFUSALS, COMPARE_RACE_IDS, type CompareBasis } from "../src/lib/compare/evidence";
import { summarizeRace, validateClaims, parseModelJson } from "../src/lib/compare/summarize";
import type { ConverseFn } from "../src/lib/chat/types";
import { snapshotFinance } from "../src/lib/finance/snapshot";
import type { FinanceOutside } from "../src/lib/finance/model";
import { candidateCards } from "../src/lib/site/candidate-cards";
import { KY_CONSTITUTIONAL_OFFICERS, KY_SENATORS } from "../src/lib/site/ky-statewide";
import { parseMapView } from "../src/lib/site/map-view";
import { chartRaces, topCommittees } from "../src/lib/site/money-charts";
import { kentuckyMoneyCards } from "../src/lib/site/today";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

test("the site is named THE VOTE and no visitor-facing Candate name is left in src", () => {
  assert.equal(brand.name, "THE VOTE");
  const hits = walk("src")
    .filter((path) => /\.(ts|tsx|md|yaml)$/.test(path))
    .filter((path) => /\bCandate\b/.test(readFileSync(path, "utf8")));
  assert.deepEqual(hits, []);
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.match(layout, /openGraph/);
  assert.match(layout, /siteName: brand\.name/);
  assert.ok(existsSync("src/app/manifest.ts"));
});

test("nav uses the eight section names in homepage order, and /updates goes to /news", () => {
  // v15: header, phone menu, tab bar and homepage eyebrows share one list of names in src/lib/tv/nav.ts.
  const nav = readFileSync("src/lib/tv/nav.ts", "utf8");
  const order = ["Election Map", "AI Tool", "News", "Finances", "Races to Watch", "Compare", "Affects Me", "Podcast & Videos"].map((text) => nav.indexOf(`label: "${text}"`));
  assert.ok(order.every((index) => index > 0), String(order));
  assert.deepEqual([...order].sort((x, y) => x - y), order);
  assert.match(nav, /href: "\/news"/);
  assert.match(nav, /href: "\/finance"/);
  for (const file of ["src/components/tv/client/PrimaryNav.tsx", "src/components/tv/Chrome.tsx", "src/components/site/MobileNavigation.tsx"]) {
    assert.match(readFileSync(file, "utf8"), /from "@\/lib\/tv\/nav"/, file);
  }
  assert.equal(NAV_LINKS[0].href, "/news");
  const updates = readFileSync("src/middleware.ts", "utf8");
  assert.match(updates, /\/updates/);
  assert.match(updates, /\/news/);
  assert.equal(existsSync("src/app/updates/page.tsx"), false);
  const news = readFileSync("src/app/news/page.tsx", "utf8");
  assert.match(news, />News<\/h1>/);
  assert.equal(news.includes("redirect("), false);
});

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}

function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  let h = max === r ? (g - b) / (max - min) : max === g ? 2 + (b - r) / (max - min) : 4 + (r - g) / (max - min);
  h *= 60;
  return h < 0 ? h + 360 : h;
}

function token(css: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(css);
  assert.ok(match, name);
  return match[1] as string;
}

function ratio(one: string, two: string): number {
  const a = luminance(one) + 0.05;
  const b = luminance(two) + 0.05;
  return Math.max(a, b) / Math.min(a, b);
}

test("accent, text and status tokens are AA on their surfaces and party is never the interface colour", () => {
  // v18: charcoal ground, flag-blue accent and links, red only for errors. Party is a neutral chip with a letter.
  const css = readFileSync("src/app/globals.css", "utf8");
  const dark = css.split('[data-theme="dark"] {')[1].split("}")[0];
  const light = css.split(':root, [data-theme="light"] {')[1].split("}")[0];
  assert.equal(token(dark, "accent").toLowerCase(), "#2f63d8");
  assert.equal(token(dark, "link").toLowerCase(), "#8fb2ff");
  // v19: layered charcoal and cream headings.
  assert.equal(token(dark, "surface").toLowerCase(), "#1d232a");
  assert.equal(token(dark, "band").toLowerCase(), "#191e24");
  assert.equal(token(dark, "cream").toLowerCase(), "#f6f1e7");
  assert.ok(ratio(token(dark, "cream"), token(dark, "bg")) >= 7, "cream on bg");
  assert.ok(ratio(token(dark, "map-ky"), token(dark, "map-1")) >= 3, "Kentucky stands out on the map");
  assert.equal(token(dark, "err").toLowerCase(), "#ff8f85");
  // v18: the brand blue is a different, more saturated hue from the light-periwinkle D stripe, so it does not read as partisan.
  const hsl = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); const l = (mx + mn) / 2; return { s: mx === mn ? 0 : (mx - mn) / mx }; };
  assert.ok(hsl(token(dark, "accent")).s - hsl(token(dark, "party-d")).s >= 0.2, "brand blue vs D stripe saturation");
  // Flag red is only for brand moments: the tricolor, the brand mark, the hero rule and the live dot.
  const redUses = css.split("\n").filter((l) => /var\(--flag-red\)/.test(l));
  assert.ok(redUses.length > 0);
  for (const l of redUses) assert.match(l, /\.hdr::after|\.hs::before|brand|linear-gradient|\.hh-rule|\.hh-live \.dot/, l);

  assert.equal(token(dark, "bg").toLowerCase(), "#14171a");
  for (const [theme, name] of [[dark, "dark"], [light, "light"]] as const) {
    const surface = token(theme, "surface");
    for (const key of ["text", "text-muted", "link", "ok", "warn", "err", "chip-text"]) {
      const against = key === "chip-text" ? token(theme, "chip-bg") : surface;
      assert.ok(ratio(token(theme, key), against) >= 4.5, `${name} ${key} on ${against}: ${ratio(token(theme, key), against)}`);
    }
    assert.ok(ratio(token(theme, "accent"), token(theme, "on-accent")) >= 4.5, `${name} on-accent`);
    assert.ok(ratio(token(theme, "border-strong"), surface) >= 3, `${name} border-strong`);
    assert.ok(ratio(token(theme, "accent-t"), token(theme, "bg")) >= 4.5, `${name} accent text on bg`);
  }
  for (const key of ["party-r", "party-d", "party-i"]) assert.ok(ratio(token(dark, key), token(dark, "surface")) >= 3, key);
  // Party never fills the map: the district and county fills come from the single-hue map ramp.
  assert.match(css, /\.em-d\.rep, \.em-c\.rep \{ fill: var\(--map-1\); \}/);
  assert.match(readFileSync("src/lib/tv/party.ts", "utf8"), /"Republican"/);
});

test("dark text, party chips and chart series retain contrast on their own surfaces", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  const dark = css.split('[data-theme="dark"] {')[1].split("}")[0];
  const pairs = [
    ["text-muted", "surface", 4.5],
    ["text-subtle", "surface", 4.5],
    ["text-muted", "bg", 4.5],
    ["accent-t", "surface", 4.5],
    ["chip-text", "chip-bg", 4.5],
    ["link", "surface", 4.5],
    ["map-on", "map-1", 3],
    ["map-on", "map-0", 3],
    ["map-on", "map-hover", 3],
    ["focus", "bg", 3],
    ["ramp-2", "surface", 3],
  ] as const;
  for (const [first, second, minimum] of pairs) {
    const value = ratio(token(dark, first), token(dark, second));
    assert.ok(value >= minimum, `${first} on ${second}: ${value}`);
  }
  // Money bars are ink on surface with patterns, so they never depend on color.
  assert.match(css, /\.fbar \{[^}]*color: var\(--ink\); background: var\(--surface\); \}/);
  assert.match(css, /\.s-c \{ background: repeating-linear-gradient/);
});

test("statewide panel lists 2 senators and the 7 constitutional officers with sources", () => {
  assert.equal(KY_SENATORS.length, 2);
  assert.deepEqual(
    KY_CONSTITUTIONAL_OFFICERS.map((row) => row.office),
    [
      "Governor",
      "Lieutenant Governor",
      "Attorney General",
      "Secretary of State",
      "State Treasurer",
      "Auditor of Public Accounts",
      "Commissioner of Agriculture",
    ],
  );
  for (const row of [...KY_SENATORS, ...KY_CONSTITUTIONAL_OFFICERS]) {
    assert.ok(row.sources.length > 0, row.name);
    for (const source of row.sources) assert.match(source.url, /^https:\/\//);
    assert.match(row.officialSite, /^https:\/\//);
    assert.match(row.term, /\d{4}/);
    if (row.photo) {
      assert.match(row.photo.license, /^(Public domain|CC0|CC BY(?:-SA)? \d+\.\d+)$/);
      assert.match(row.photo.sourceUrl, /^https:\/\//);
      assert.ok(existsSync(join("public", row.photo.src)), row.photo.src);
    }
  }
  const beshear = KY_CONSTITUTIONAL_OFFICERS.find((row) => row.office === "Governor");
  assert.equal(beshear?.name, "Andy Beshear");
  const text = `${beshear?.term} ${beshear?.note}`;
  assert.equal(/seeking|re-?election|running for/i.test(text), false);
  assert.match(text, /Term-limited in 2027/);
  assert.ok(KY_CONSTITUTIONAL_OFFICERS.every((row) => row.photo?.credit));
});

test("map view parses only the three Kentucky views", () => {
  assert.equal(parseMapView("county"), "county");
  assert.equal(parseMapView("statewide"), "statewide");
  assert.equal(parseMapView("national"), "congressional");
  assert.equal(parseMapView(undefined), "congressional");
});

test("candidate cards carry photo or initials, party, and one seat label", () => {
  const senate = candidateCards("2026-senate-KY");
  assert.ok(senate.length >= 3);
  assert.ok(senate.every((person) => person.openSeat));
  assert.ok(senate.some((person) => person.photo));
  assert.ok(senate.some((person) => person.photo === null));
  assert.equal(seatLabel({ holdsOffice: true, openSeat: false, writeIn: false }), "Current officeholder");
  assert.equal(seatLabel({ holdsOffice: false, openSeat: true, writeIn: false }), "Open seat");
  assert.equal(seatLabel({ holdsOffice: false, openSeat: false, writeIn: false }), null);
  assert.equal(seatLabel({ holdsOffice: false, openSeat: true, writeIn: true }), "Write-in");
  const district1 = candidateCards("2026-house-KY-01");
  assert.ok(district1.some((person) => person.holdsOffice && seatLabel(person) === "Current officeholder"));
  assert.equal(district1.some((person) => seatLabel(person) === "Open seat"), false);
});

test("feed cards name a person for the headshot and draw a mark for groups", () => {
  const cards = kentuckyMoneyCards(snapshotFinance(), "2026-11-02T19:42:16Z");
  const all = [...cards.spending, ...cards.receipts, ...cards.filings];
  assert.ok(all.some((card) => card.personId === "S6KY00286"));
  assert.ok(all.every((card) => card.group.length > 0));
  assert.equal(groupInitials("Kentucky 4th PAC"), "K4");
  assert.equal(groupInitials("Committee for the Future"), "CF");
  assert.equal(groupInitials("!!!"), "·");
});

test("money charts use stored FEC totals and never draw a missing total as zero", () => {
  const races = chartRaces();
  assert.equal(races.length, 7);
  const senate = races.find((race) => race.raceId === "2026-senate-KY");
  assert.ok(senate);
  assert.equal(senate.people[0]?.name, "Andy Barr");
  assert.ok(senate.missing.includes("Thomas Michael Murphy"));
  assert.equal(senate.people.some((person) => person.name === "Thomas Michael Murphy"), false);
  for (const race of races) {
    for (let i = 1; i < race.people.length; i += 1) {
      assert.ok((race.people[i - 1]?.raised ?? 0) >= (race.people[i]?.raised ?? 0));
    }
  }
  // v13: plain words, not "M" or "K".
  assert.equal(shortMoney(12_476_747.89), "$12.5 million");
  assert.equal(shortMoney(1_553_857.1), "$1.6 million");
  assert.equal(shortMoney(303_598.89), "$304,000");
  assert.equal(shortMoney(0), "$0");
});

test("top committees sum outside spending for nominees only", () => {
  const row = (committeeId: string, candidateId: string, support: "support" | "oppose", total: number): FinanceOutside => ({
    candidateId,
    raceId: null,
    candidateName: null,
    committeeId,
    committeeName: `GROUP ${committeeId}`,
    support,
    cycle: 2026,
    total,
    count: 1,
    sourceUrl: "https://www.fec.gov/",
    sourceLabel: "FEC independent expenditures",
    updatedAt: "2026-11-01T00:00:00Z",
  });
  const nominees = new Map([
    ["S1", "Ann"],
    ["S2", "Bo"],
  ]);
  const ranked = topCommittees(
    [row("C1", "S1", "support", 100), row("C1", "S2", "oppose", 50), row("C2", "S1", "support", 120), row("C3", "LOSER", "support", 999)],
    nominees,
  );
  assert.deepEqual(ranked.map((item) => [item.committeeId, item.total]), [
    ["C1", 150],
    ["C2", 120],
  ]);
  assert.deepEqual(ranked[0]?.candidates, ["Ann", "Bo"]);
  assert.equal(ranked[0]?.support, 100);
  assert.equal(ranked[0]?.oppose, 50);
  assert.match(ranked[0]?.sourceUrl ?? "", /fec\.gov\/data\/committee\/C1\//);
});

function senateBasis(): CompareBasis {
  const basis = compareBasis("2026-senate-KY");
  assert.ok(basis);
  return basis;
}

test("compare basis holds only cited records and ballot facts", () => {
  for (const id of COMPARE_RACE_IDS) {
    const basis = compareBasis(id);
    assert.ok(basis, id);
    for (const row of basis.evidence) assert.match(row.sourceUrl, /^https:\/\//);
    for (const claim of basis.know) {
      assert.ok(claim.cites.length > 0);
      for (const cite of claim.cites) assert.ok(basis.evidence.some((row) => row.id === cite));
    }
  }
  assert.equal(compareBasis("2026-house-CA-01"), null);
  const senate = senateBasis();
  assert.ok(senate.know.some((claim) => /Open seat/.test(claim.text)));
});

test("compare vote evidence names the bill and retains its roll-call citation", () => {
  const vote = senateBasis().evidence.find((row) => row.personId === "S6KY00286" && row.kind === "vote");
  assert.equal(vote?.text, "Voted Yea on S. 2403 (Retire through Ownership Act).");
  assert.equal(vote?.sourceUrl, "https://clerk.house.gov/evs/2026/roll314.xml");
});

test("claims without two candidates' citations, with unknown ids, or with predictions are dropped", () => {
  const basis = senateBasis();
  const barr = basis.evidence.find((row) => row.personName === "Andy Barr")?.id as string;
  const barr2 = basis.evidence.filter((row) => row.personName === "Andy Barr")[1]?.id as string;
  const booker = basis.evidence.find((row) => row.personName === "Charles Booker")?.id as string;
  const kept = validateClaims(
    [
      { text: "Barr and Booker take different approaches on data centers.", cites: [barr, booker] },
      { text: "No citation at all.", cites: [] },
      { text: "Only one candidate cited.", cites: [barr, barr2] },
      { text: "Made-up id.", cites: ["E999", booker] },
      { text: "Barr will win this race.", cites: [barr, booker] },
      { text: "Barr is the worst candidate; Booker is the strongest choice.", cites: [barr, booker] },
      { text: "Booker is the better candidate on housing.", cites: [barr, booker] },
      { text: "Barr is the front-runner and Booker the underdog.", cites: [barr, booker] },
      { text: "Booker is rated higher than Barr by teachers.", cites: [barr, booker] },
      { text: "Voters should choose Barr.", cites: [barr, booker] },
      { text: "Ballot ids do not count as candidate records.", cites: ["B1", booker] },
      "not an object",
    ],
    basis,
  );
  assert.deepEqual(kept.map((claim) => claim.text), ["Barr and Booker take different approaches on data centers."]);
  assert.deepEqual(validateClaims("nope", basis), []);
  // Ordinary policy wording that happens to use comparison words still passes.
  assert.equal(
    validateClaims([{ text: "Barr backs stronger border security; Booker backs better pay for teachers.", cites: [barr, booker] }], basis).length,
    1,
  );
  assert.deepEqual(parseModelJson('```json\n{"differ":[],"agree":[]}\n```'), { differ: [], agree: [] });
  assert.equal(parseModelJson("no json here"), null);
});

test("compare summary uses the model only through validated claims, and refuses plainly otherwise", async () => {
  const basis = senateBasis();
  const barr = basis.evidence.find((row) => row.personName === "Andy Barr")?.id as string;
  const booker = basis.evidence.find((row) => row.personName === "Charles Booker")?.id as string;
  let sawNoTools = false;
  const fake: ConverseFn = async (input) => {
    sawNoTools = input.noTools === true;
    assert.match(input.messages[0]?.content[0] && "text" in input.messages[0].content[0] ? input.messages[0].content[0].text : "", /Records:/);
    return {
      stopReason: "end_turn",
      message: {
        role: "assistant",
        content: [{ text: JSON.stringify({ differ: [{ text: "They differ on data centers.", cites: [barr, booker] }], agree: [{ text: "Uncited.", cites: [] }] }) }],
      },
    };
  };
  const ai = await summarizeRace(basis, { converse: fake, modelId: "test" });
  assert.equal(sawNoTools, true);
  assert.equal(ai.mode, "ai");
  assert.equal(ai.differ.length, 1);
  assert.equal(ai.agree.length, 0);
  assert.equal(ai.agreeRefusal, REFUSALS.agree);
  assert.equal(ai.differRefusal, null);

  const off = await summarizeRace(basis, { converse: null, modelId: "test" });
  assert.equal(off.mode, "records");
  assert.equal(off.differRefusal, null);
  assert.equal(off.agreeRefusal, null);

  const toolCall: ConverseFn = async () => ({ stopReason: "tool_use", message: { role: "assistant", content: [] } });
  assert.equal((await summarizeRace(basis, { converse: toolCall, modelId: "test" })).mode, "records");

  const broken: ConverseFn = async () => {
    throw new Error("boom");
  };
  assert.equal((await summarizeRace(basis, { converse: broken, modelId: "test" })).mode, "records");

  const thin: CompareBasis = { ...basis, evidence: basis.evidence.filter((row) => !row.personId || row.personName === "Andy Barr") };
  let called = false;
  const never: ConverseFn = async () => {
    called = true;
    throw new Error("should not be called");
  };
  const refused = await summarizeRace(thin, { converse: never, modelId: "test" });
  assert.equal(called, false);
  assert.equal(refused.differRefusal, REFUSALS.notEnough);
  assert.equal(refused.agreeRefusal, REFUSALS.notEnough);
});

test("the full Senate comparison allows enough output for cited differences and agreements", async () => {
  const basis = senateBasis();
  assert.equal(basis.people.length, 4);
  const barr = basis.evidence.find((row) => row.personName === "Andy Barr" && row.text.includes("Ratepayer Protection Act"));
  const booker = basis.evidence.find((row) => row.personName === "Charles Booker" && row.text.includes("pause"));
  assert.ok(barr && booker);
  const cites = [barr.id, booker.id];
  const differ = [{ text: "Barr voted for the Ratepayer Protection Act. Booker supports a pause on new AI data centers.", cites }];
  const agree = [{ text: "Barr and Booker both support addressing household costs.", cites: ["E1", "E15"] }];
  const summary = await summarizeRace(basis, {
    modelId: "test",
    converse: async ({ maxTokens }) => {
      const complete = maxTokens > 900;
      return {
        stopReason: complete ? "end_turn" : "max_tokens",
        message: {
          role: "assistant",
          content: [{ text: complete ? JSON.stringify({ differ, agree }) : '{"differ":[' }],
        },
      };
    },
  });
  assert.equal(summary.mode, "ai");
  assert.deepEqual(summary.differ, differ);
  assert.deepEqual(summary.agree, agree);
  assert.ok([...differ, ...agree].every((claim) =>
    claim.cites.every((id) => summary.evidence.some((row) => row.id === id && row.sourceUrl))));
});

test("home runs the eight sections in nav order, with pause controls on everything that moves", () => {
  // v15 home: hero film, then Election Map, AI Tool, News, Finances, Races to Watch, Compare and Affects Me.
  const page = readFileSync("src/app/page.tsx", "utf8");
  const order = ["<HomeHero", "<HomeMap", "<HomeAsk", "<HomeNews", "<HomeMoney", "<HomeRaces", "<HomeCompare", "<HomeAffects"].map((tag) => page.indexOf(tag));
  assert.ok(order.every((index) => index > 0), String(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  const film = readFileSync("src/components/tv/client/home/HeroFilm.tsx", "utf8");
  assert.match(film, /Pause film/);
  assert.match(film, /Play film/);
  assert.match(film, /prefers-reduced-motion: reduce/);
  const motion = readFileSync("src/components/tv/client/home/Motion.tsx", "utf8");
  assert.match(motion, /Pause \$\{label\}/);
  // v20: home News is a still lead story plus a ruled headline list, so it has nothing to pause.
  assert.doesNotMatch(readFileSync("src/components/tv/home/HomeNews.tsx", "utf8"), /belt/);
  assert.match(readFileSync("src/components/tv/home/HomeMoney.tsx", "utf8"), /<MotionGroup /);
  assert.match(readFileSync("src/app/globals.css", "utf8"), /prefers-reduced-motion/);
});

test("comparison requests for the same race share one model call while it runs", async () => {
  const { singleFlight } = await import("../src/lib/compare/single-flight");
  const pending = new Map<string, Promise<number>>();
  let calls = 0;
  let release: (value: number) => void = () => {};
  const work = () => {
    calls += 1;
    return new Promise<number>((resolve) => {
      release = resolve;
    });
  };
  const first = singleFlight(pending, "race", work);
  const second = singleFlight(pending, "race", work);
  assert.equal(first, second);
  assert.equal(calls, 1);
  release(7);
  assert.deepEqual(await Promise.all([first, second]), [7, 7]);
  assert.equal(pending.size, 0);
  await singleFlight(pending, "race", async () => {
    calls += 1;
    return 8;
  });
  assert.equal(calls, 2);
});
