import { styles } from "./helpers/styles";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createRateLimiter, trustedClientAddress } from "../src/lib/chat/rate-limit";
import { CHAT_SYSTEM_PROMPT } from "../src/lib/chat/prompt";
import { compareBasis, compareOption, COMPARE_RACE_IDS } from "../src/lib/compare/evidence";
import { AI_CACHE_MS, createCompareService, FALLBACK_CACHE_MS } from "../src/lib/compare/service";
import { recordsOnlySummary, type CompareSummary } from "../src/lib/compare/summarize";

function summary(mode: "ai" | "records"): CompareSummary {
  const basis = compareBasis("2026-senate-KY");
  assert.ok(basis);
  return { ...recordsOnlySummary(basis, null), mode };
}

test("compare service caches answers, caches failures briefly, and caps model calls", async () => {
  let clock = 1_000_000;
  let calls = 0;
  let mode: "ai" | "records" = "records";
  const service = createCompareService({
    now: () => clock,
    limiter: createRateLimiter({ limit: 100, windowMs: 60_000 }),
    globalLimiter: createRateLimiter({ limit: 2, windowMs: 60_000 }),
    summarize: async () => {
      calls += 1;
      return summary(mode);
    },
  });
  assert.equal(await service.handle("2026-house-CA-01", "a"), null);

  for (let i = 0; i < 5; i += 1) assert.equal((await service.handle("2026-senate-KY", `visitor-${i}`))?.status, 200);
  assert.equal(calls, 1);
  clock += FALLBACK_CACHE_MS + 1;
  mode = "ai";
  await service.handle("2026-senate-KY", "a");
  assert.equal(calls, 2);
  clock += FALLBACK_CACHE_MS * 2;
  await service.handle("2026-senate-KY", "b");
  assert.equal(calls, 2);
  clock += AI_CACHE_MS;

  await service.handle("2026-house-KY-01", "c");
  await service.handle("2026-house-KY-02", "d");
  const capped = await service.handle("2026-house-KY-03", "e");
  assert.equal(capped?.status, 429);
  assert.ok(capped?.headers?.["retry-after"]);
  assert.equal(calls, 4);
});

test("compare shares one daily check for concurrent misses and skips cache hits", async () => {
  let checks = 0;
  const service = createCompareService({
    limiter: createRateLimiter({ limit: 100, windowMs: 60_000 }),
    globalLimiter: createRateLimiter({ limit: 100, windowMs: 60_000 }),
    usesModel: (basis) => basis.raceId !== "2026-house-KY-01",
    dailyLimiter: {
      async take() {
        checks++;
        return checks === 1 ? { ok: true } : { ok: false, retryAfterSeconds: 10 };
      },
    },
    summarize: async () => summary("ai"),
  });
  const race = "2026-senate-KY";
  const results = await Promise.all([service.handle(race, "a"), service.handle(race, "b")]);
  assert.deepEqual(results.map((result) => result?.status), [200, 200]);
  assert.equal((await service.handle(race, "c"))?.status, 200);
  assert.equal((await service.handle("2026-house-KY-01", "d"))?.status, 200);
  assert.equal(checks, 1);
  const denied = await service.handle("2026-house-KY-02", "e");
  assert.equal(denied?.status, 429);
  assert.equal(denied?.body.error, "rate_limited");
  assert.equal(denied?.headers?.["retry-after"], "10");
  assert.equal(checks, 2);
});

test("concurrent requests for one race spend one global slot and keep separate IP limits", async () => {
  let summaries = 0;
  const service = createCompareService({
    limiter: createRateLimiter({ limit: 1, windowMs: 60_000 }),
    globalLimiter: createRateLimiter({ limit: 2, windowMs: 60_000 }),
    async summarize(basis) {
      summaries += 1;
      return recordsOnlySummary(basis, null);
    },
  });
  const raceId = "2026-senate-KY";
  const results = await Promise.all(
    ["a", "b", "c", "d"].map((ip) => service.handle(raceId, ip)),
  );
  assert.deepEqual(results.map((result) => result?.status), [200, 200, 200, 200]);
  assert.equal(summaries, 1);

  const otherRace = "2026-house-KY-01";
  assert.equal((await service.handle(otherRace, "a"))?.status, 429);
  assert.equal((await service.handle(otherRace, "b"))?.status, 429);
  assert.equal((await service.handle(otherRace, "e"))?.status, 200);
  assert.equal(summaries, 2);
  assert.equal((await service.handle("2026-house-KY-02", "f"))?.status, 429);
});

test("compare subtracts both counter waits from the summary budget", async () => {
  let clock = 1_000_000;
  const service = createCompareService({
    now: () => clock,
    limiter: { take: () => { clock += 1_000; return { ok: true }; } },
    globalLimiter: createRateLimiter({ limit: 2, windowMs: 60_000 }),
    dailyLimiter: { take: () => { clock += 1_500; return { ok: true }; } },
    usesModel: () => true,
    async summarize(basis, budgetMs) {
      assert.equal(budgetMs, 12_500);
      return recordsOnlySummary(basis, null);
    },
  });
  assert.equal((await service.handle("2026-senate-KY", "a"))?.status, 200);
});

test("rate-limit address comes from the CloudFront viewer hop", () => {
  const req = (xff: string) => new Request("https://example.com/api/compare", { headers: { "x-forwarded-for": xff } });
  assert.equal(trustedClientAddress(req("203.0.113.9, 64.252.67.70")), "203.0.113.9");
  assert.equal(trustedClientAddress(req("1.1.1.1, 203.0.113.9, 64.252.67.70")), "203.0.113.9");
  assert.equal(trustedClientAddress(req("203.0.113.9")), "203.0.113.9");
  assert.equal(trustedClientAddress(new Request("https://example.com/")), "unknown");
  assert.equal(trustedClientAddress(req("1.1.1.1, <script>, 64.252.67.70")), "unknown");
  assert.match(readFileSync("src/app/api/compare/route.ts", "utf8"), /trustedClientAddress\(request\)/);
});

test("home page sends only race titles and ballot facts; candidate records load per race", () => {
  for (const id of COMPARE_RACE_IDS) {
    const basis = compareBasis(id);
    assert.ok(basis);
    const option = compareOption(basis);
    assert.equal(option.ballot.every((row) => !row.personId), true);
    assert.equal("evidence" in option, false);
    for (const claim of option.know) for (const cite of claim.cites) assert.ok(option.ballot.some((row) => row.id === cite));
  }
  const records = summary("records");
  assert.ok(records.evidence.length > 0);
  assert.equal(records.evidence.every((row) => row.personId), true);
  const page = readFileSync("src/app/page.tsx", "utf8");
  const hero = readFileSync("src/components/tv/home/HomeHero.tsx", "utf8");
  assert.equal(/evidence|compareBasis|"use client"/.test(page + hero), false);
});

test("candidate photos fill the same box on every screen", () => {
  const css = styles;
  assert.match(css, /\.face img \{ width: 100%; height: 100%; object-fit: cover;/);
  assert.match(css, /\.face img \{ position: absolute; inset: 0; \}/);
  assert.match(css, /\.ccard \.ph img \{ width: 100%; height: 100%; object-fit: cover;/);
  assert.match(css, /\.ccard \.ph img \{ position: absolute; inset: 0; \}/);
});

test("Ask covers the 50 states and the map tabs say what they show", () => {
  assert.match(CHAT_SYSTEM_PROMPT, /all 50 states/);
  assert.match(CHAT_SYSTEM_PROMPT, /Kentucky/);
  assert.equal(/President, Senate, and House races/.test(CHAT_SYSTEM_PROMPT), false);
  assert.equal(/ask which state or race/i.test(CHAT_SYSTEM_PROMPT), false);
  const map = readFileSync("src/app/states/[state]/page.tsx", "utf8");
  assert.match(map, /label: "Congressional"/);
  assert.match(map, /label: "Statewide"/);
  assert.match(map, /label: "County"/);
});

test("the records comparison includes evidence", () => {
  assert.ok(summary("records").evidence[0]);
});
