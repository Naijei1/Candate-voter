import test from "node:test";
import assert from "node:assert/strict";
import { GET } from "../src/app/api/search-index/route";
import { siteIndex } from "../src/lib/view";
test("static index returns the public directory", async () => {
  const response = GET();
  assert.equal(response.headers.get("cache-control"), "public, max-age=3600");
  const rows = await response.json();
  assert(Array.isArray(rows));
  assert.equal(rows.length, siteIndex().length);
  assert.equal(rows.filter((row) => row.h.startsWith("/states/")).length, 50);
});
