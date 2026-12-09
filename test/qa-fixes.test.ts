import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { createCompareService } from "../src/lib/compare/service";
import { summarizeRace } from "../src/lib/compare/summarize";
import { postChat, type ChatDeps } from "../src/lib/chat/handler";
import { executeChatTool } from "../src/lib/chat/tools";
import { RESULTS_VISIBLE } from "../src/lib/tv/results-gate";
import { activityCards } from "../src/lib/site/news-activity";
import type { TodayCard } from "../src/lib/site/today";
import { createRateLimiter } from "../src/lib/chat/rate-limit";
import type { ConverseFn } from "../src/lib/chat/types";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { certificationPhrase } from "../src/lib/site/certified-results";
import { compareBasis } from "../src/lib/compare/evidence";
import { shownName } from "../src/lib/site/ky-officeholders";

const now = new Date("2026-11-24T18:00:00Z");

test("certification copy follows the calendar day and does not name a winner", () => {
  assert.equal(certificationPhrase("2026-11-23", now), "Certification was due Nov 23.");
  assert.equal(certificationPhrase("2026-11-24", now), "Certification is due Nov 24.");
  assert.equal(certificationPhrase("2026-11-25", now), "Certification due Nov 25.");
  const basis = compareBasis("2026-senate-KY");
  assert.ok(basis?.know.some((claim) => claim.text.includes("was not a candidate")));
  assert.equal(basis?.know.some((claim) => /is not a candidate/.test(claim.text)), false);
});

test("public names use the shorter officeholder form when it is the same person", () => {
  assert.equal(shownName("James R. Comer", "H6KY01110"), "James Comer");
  assert.equal(shownName("S. Brett Guthrie", "H8KY02031"), "Brett Guthrie");
  assert.equal(shownName("Hal Rogers", "H0KY05015"), "Hal Rogers");
  assert.equal(shownName("Jay J Bowman", "H6KY06234"), "Jay J Bowman");
});

test("dead campaign and X links are not stored", () => {
  const profiles = readFileSync("data/ky-profiles.json", "utf8");
  const filings = readFileSync("src/content/fec/2026-senate-ky.json", "utf8");
  for (const url of ["campbell4congress.info", "x.com/barrforsenate", "x.com/Bowman2026_KY", "NATEMORRIS.COM", "natemorris.com"]) {
    assert.equal(profiles.includes(url), false, url);
    assert.equal(filings.includes(url), false, url);
  }
  assert.match(profiles, /barrforsenate\.com/);
});

test("the hero opens on the public-domain voting excerpt", () => {
  const film = JSON.parse(readFileSync("data/ky-hero-film.json", "utf8")) as { title: string; license: string }[];
  assert.equal(film[0]?.title, "Tuesday in November");
  assert.match(film[0]?.license ?? "", /Public domain/);
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /Voters marking ballots/);
});

test("news and finance can be cached, and unknown routes are real 404s", () => {
  const news = readFileSync("src/app/news/page.tsx", "utf8");
  const finance = readFileSync("src/app/finance/page.tsx", "utf8");
  assert.match(news, /export const revalidate = 3600/);
  assert.match(finance, /export const revalidate = 3600/);
  assert.equal(news.includes("force-dynamic"), false);
  assert.equal(finance.includes("force-dynamic"), false);
  assert.equal(news.includes("searchParams"), false);
  assert.equal(finance.includes("searchParams"), false);
  assert.equal(existsSync("src/app/loading.tsx"), false);
  assert.equal(existsSync("src/app/about/page.tsx"), false);
  const middleware = readFileSync("src/middleware.ts", "utf8");
  assert.match(middleware, /pathname = "\/news"/);
  assert.match(middleware, /hash = "map"/);
  // v12: the county guide replaces the stepped GuideFlow; write-ins are labeled in the shared person view.
  assert.match(readFileSync("src/components/tv/client/Guide.tsx", "utf8"), /Pick the one on your voter card/);
  assert.match(readFileSync("src/lib/tv/people.ts", "utf8"), /person\.role === "write-in" \? "Write-in" : person\.party/);
});

test("Ask's Kentucky ballot tool returns the stored ballot, money, primaries and results status", async () => {
  const ctx = { repo: new MemoryVoterRepository(), env: {}, now, root: "https://voter.example", cycle: 2026, state: "KY" };
  const senate = await executeChatTool("get_kentucky_ballot", { raceId: "2026-senate-KY" }, ctx);
  assert.equal(senate.ok, true);
  if (!senate.ok) return;
  const senateText = JSON.stringify(senate.content);
  for (const name of ["Andy Barr", "Charles Booker", "Christopher Campbell", "Thomas Michael Murphy"]) assert.match(senateText, new RegExp(name));
  assert.doesNotMatch(senateText, /Nate Morris/);
  assert.match(senateText, /"party":"Republican Party","winner":"Andy Barr"/);
  assert.match(senateText, /"party":"Democratic Party","winner":"Charles Booker"/);
  assert.match(senateText, /"spent":14615968\.43/);
  assert.doesNotMatch(senateText, /outside|independent expenditure/i);
  assert.ok(senate.sources.some((source) => /elect\.ky\.gov/.test(source.url)));

  const fromSenatePage = await executeChatTool("get_kentucky_ballot", { name: "McGarvey" }, { ...ctx, raceId: "2026-senate-KY", office: "senate" as const });
  assert.equal(fromSenatePage.ok, true);
  if (!fromSenatePage.ok) return;
  const mcgarvey = JSON.stringify(fromSenatePage.content);
  assert.match(mcgarvey, /Kentucky District 3/);
  assert.match(mcgarvey, /"raised":1998328\.22/);
  assert.match(mcgarvey, /"spent":1327899\.66/);
  assert.ok(fromSenatePage.sources.some((source) => source.as_of === "2026-10-14" && /fec\.gov/.test(source.url)));

  const general = (senate.content.races as Array<{ general: { status: string; winner?: string; certificationDue?: string | null } }>)[0]?.general;
  if (RESULTS_VISIBLE) assert.deepEqual(general, { status: "won", winner: "Andy Barr", certified: "2026-11-23" });
  else assert.equal(general?.status, "not certified yet");

  const bad = await executeChatTool("get_kentucky_ballot", { raceId: "2026-senate-OH" }, ctx);
  assert.equal(bad.ok, false);
});

test("Ask compares two Kentucky candidates from stored records without the model", async () => {
  const repo = new MemoryVoterRepository();
  let calls = 0;
  const converse: ConverseFn = async () => {
    calls += 1;
    throw new Error("model should not be called");
  };
  const compare = createCompareService({
    limiter: createRateLimiter({ limit: 5, windowMs: 60_000 }),
    globalLimiter: createRateLimiter({ limit: 5, windowMs: 60_000 }),
    async summarize(basis) {
      const cites = basis.people.map((person) => basis.evidence.find((row) => row.personId === person.id)?.id);
      const result = JSON.stringify({
        differ: [{ text: "Barr and Booker addressed the cost of living in different ways.", cites }],
        agree: [{ text: "Both candidates discussed costs.", cites }],
      });
      return summarizeRace(basis, {
        modelId: "test",
        converse: async () => ({
          stopReason: "end_turn",
          message: { role: "assistant", content: [{ text: result }] },
        }),
      });
    },
  });
  const deps: ChatDeps = {
    env: { CANDATE_CHAT_ENABLED: "true" },
    now,
    repository: () => repo,
    converse,
    siteRoot: "https://voter.example",
    dailyLimiter: { take: () => ({ ok: true }) },
    rateLimiter: createRateLimiter({ limit: 20, windowMs: 60_000 }),
    compare,
  };
  const response = await postChat(new Request("https://voter.example/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
    body: JSON.stringify({ message: "Where do Barr and Booker differ and agree?", cycle: 2026, state: "KY" }),
  }), deps);
  assert.equal(response.status, 200);
  const compared = ((await response.json()) as { answer_markdown: string }).answer_markdown;

  // The Nov 3, 2026 general results are certified (SBE, 2026-11-23). The Nova tool loop
  // reads them through get_kentucky_ballot, which must hand the model the certified winner.
  const wonTool = await executeChatTool("get_kentucky_ballot", { raceId: "2026-senate-KY" }, { repo: new MemoryVoterRepository(), env: {}, now, root: "https://voter.example", cycle: 2026, state: "KY" });
  assert.equal(wonTool.ok, true);
  if (!wonTool.ok) return;
  const wonGeneral = (wonTool.content.races as Array<{ general: { status: string; winner?: string; certified?: string | null } }>)[0]?.general;
  assert.equal(wonGeneral?.status, "won");
  assert.equal(wonGeneral?.winner, "Andy Barr");
  assert.equal(wonGeneral?.certified, "2026-11-23");
  assert.match(compared, /Where they differ/);
  assert.match(compared, /Where they agree/);
  assert.equal(calls, 0);
});

test("activity keeps receipts and spending when filings already fill a page", () => {
  const card = (id: string, personId: string): TodayCard => ({
    id, title: id, text: id, date: "2026-11-01", when: "Nov 1", sourceName: "FEC", sourceUrl: "https://www.fec.gov",
    personId, personName: personId, group: personId,
  });
  const cards = activityCards({
    filings: Array.from({ length: 13 }, (_, index) => card(`filing-${index}`, "filer")),
    receipts: [card("receipt-1", "raiser")],
    spending: [card("spend-1", "spender")],
  }, "");
  assert.equal(cards.filter((item) => item.id.startsWith("filing")).length, 12);
  assert.ok(cards.some((item) => item.id === "receipt-1"));
  assert.ok(cards.some((item) => item.id === "spend-1"));
});
