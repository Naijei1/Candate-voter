import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { groupResults, optionsFor, loadIndex } from "../src/lib/search/client";
import type { IndexEntry } from "../src/lib/model";

test("group order, cap and final option", () => {
  const rows: IndexEntry[] = ["Committees", "Candidates", "Races", "Pages", "Races", "Officials"].map((g, i) => ({
    g: g as IndexEntry["g"],
    t: g,
    s: "",
    h: i === 3 ? "/states/ky" : g === "Officials" ? "/states/ny#delegation" : "/",
  }));
  assert.deepEqual(
    groupResults(rows, 1).map((group) => [group.label, group.rows.length]),
    [
      ["States", 1],
      ["Officials", 1],
      ["Races", 1],
      ["Candidates", 1],
      ["Pages", 1],
    ],
  );
  assert.equal(optionsFor(rows, "a b").at(-1)?.h, "/search?q=a%20b");
  for (const file of readdirSync("src/components/search"))
    assert.doesNotMatch(readFileSync("src/components/search/" + file, "utf8"), /siteIndex/);
});
test("index retries after failure and shares a successful fetch", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () =>
    ++calls === 1 ? new Response(null, { status: 503 }) : Response.json([]),
  );
  await assert.rejects(loadIndex(), /unavailable/);
  await Promise.all([loadIndex(), loadIndex()]);
  assert.equal(calls, 2);
});
