import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseChatSuccess } from "../src/lib/chat/ui";

test("state data reads the refresh timestamp alongside groups", () => {
  const page = readFileSync(new URL("../src/app/states/[state]/page.tsx", import.meta.url), "utf8");
  const read = readFileSync(new URL("../src/lib/tv/federal.ts", import.meta.url), "utf8");
  assert.doesNotMatch(page, /DataRefreshedBanner/);
  assert.match(read, /const watermark = await repo\.getWatermark\(\)[^]*?refreshedAt: watermark\?\.updatedAt \?\? null/);
  assert.equal(page.includes("loadRefreshedAt"), false);
});

test("race pages omit duplicate filing notes", () => {
  const race = readFileSync(new URL("../src/app/races/[raceId]/page.tsx", import.meta.url), "utf8");
  assert.equal(race.includes("multiFilingNote"), false);
  assert.equal(race.includes("<p className=\"mt-1 text-sm leading-6 text-muted\">{candidate.multiFilingNote}</p>"), false);
});

test("Ask parses a human citation title with optional refreshedAt", () => {
  const parsed = parseChatSuccess({
    answer_markdown: "Stored filings for U.S. Senate, Kentucky.",
    sources: [
      {
        title: "U.S. Senate, Kentucky",
        url: "https://www.fec.gov/data/elections/senate/KY/2026/",
        as_of: "2026-10-26T17:00:00Z",
      },
    ],
    refused: false,
    mode: "factual",
    refreshedAt: "2026-10-26T18:48:47.307Z",
  });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.sources[0]?.title, "U.S. Senate, Kentucky");
});
