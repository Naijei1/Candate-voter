import assert from "node:assert/strict";
import test from "node:test";
import { defineTool } from "../src/lib/chat/tools";
import { timeUntil } from "../src/lib/core/async";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";

test("an absent deadline has no timeout", () => {
  assert.equal(timeUntil(undefined), null);
});

test("filing tools stamp nested records without changing the original", async () => {
  const row = Object.freeze({ as_of: " unknown " });
  const tool = defineTool("list_races", async () => ({
    ok: true, records: 1, sources: [], snippets: [], content: { rows: [row] },
  }));
  const result = await tool.run({}, {
    repo: new MemoryVoterRepository(), now: new Date(), env: {}, root: "",
  });
  assert.ok(result.ok);
  assert.deepEqual(result.content.rows, [{ as_of: "unknown" }]);
  assert.equal(row.as_of, " unknown ");
});
