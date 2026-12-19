import assert from "node:assert/strict";
import test from "node:test";
import { buildMetadata } from "../src/lib/seo";

test("buildMetadata preserves canonical when options.alternates is provided", () => {
  const meta = buildMetadata("Test", "/test", {
    alternates: { types: { "application/rss+xml": "/feed.xml" } },
  });
  assert.equal(meta.title, "Test");
  assert.equal(meta.alternates?.canonical, "/test");
  assert.deepEqual(meta.alternates?.types, { "application/rss+xml": "/feed.xml" });
});
