import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

test("header and footer links have pages", () => {
  const chrome = readFileSync("src/components/layout/Chrome.tsx", "utf8");
  const hrefs = new Set<string>();
  for (const match of chrome.matchAll(/href(?:=|: )\"(\/[^\"#?]*)/g)) {
    const path = match[1];
    if (path && path !== "/") hrefs.add(path);
  }
  assert.equal(hrefs.has("/measures"), false);
  assert.equal(hrefs.has("/polls"), false);
  for (const path of hrefs) {
    const page = `src/app${path}/page.tsx`;
    assert.equal(existsSync(page), true, page);
  }
});
