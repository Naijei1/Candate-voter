import test from "node:test";
import assert from "node:assert/strict";
import { GET } from "../src/app/api/search-index/route";
import { fullIndex } from "../src/lib/search/siteIndex";
test("static index returns the public directory", async () => {
  const response = GET();
  assert.equal(response.headers.get("cache-control"), "public, max-age=3600");
  const rows = await response.json();
  assert(Array.isArray(rows));
  assert.equal(rows.length, fullIndex().length);
  assert.equal(rows.filter((row) => row.g === "Pages" && row.h.startsWith("/states/")).length, 50);
});
