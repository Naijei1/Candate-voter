import assert from "node:assert/strict";
import test from "node:test";
import { parseChatSuccess } from "../src/lib/chat/browser";

test("Ask parses a human citation title with optional refreshedAt", () => {
  const parsed = parseChatSuccess({ answer_markdown: "Stored filings for U.S. Senate, Kentucky.", sources: [{ title: "U.S. Senate, Kentucky", url: "https://www.fec.gov/data/elections/senate/KY/2026/", as_of: "2026-10-26T17:00:00Z" }], refused: false, mode: "factual", refreshedAt: "2026-10-26T18:48:47.307Z" });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.sources[0]?.title, "U.S. Senate, Kentucky");
});
