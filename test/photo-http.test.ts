import { deepEqual, equal, ok } from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createHttp, retryAfterMs } from "../scripts/photos/http.mjs";

test("Retry-After accepts seconds and HTTP dates", () => {
  equal(retryAfterMs("5", 0), 5000);
  equal(retryAfterMs("Wed, 23 Dec 2026 23:00:05 GMT", Date.parse("Wed, 23 Dec 2026 23:00:00 GMT")), 5000);
  equal(retryAfterMs(""), null);
});

test("photo HTTP helper caches, honors Retry-After, and stops after backoff", async () => {
  const cacheDir = mkdtempSync(join(tmpdir(), "photo-http-"));
  const waits: number[] = [];
  let calls = 0;
  const fetchFn = async () => {
    calls += 1;
    if (calls === 1) return new Response("slow", { status: 429, headers: { "retry-after": "1" } });
    return new Response("ok", { status: 200 });
  };
  const http = createHttp({
    fetch: fetchFn,
    cacheDir,
    contact: "test",
    sleep: async (ms: number) => { waits.push(ms); },
    now: () => 0,
  });
  equal(await http.text("https://example.test/a"), "ok");
  equal(calls, 2);
  ok(waits.includes(1000));
  equal(await http.text("https://example.test/a"), "ok");
  equal(calls, 2);

  let fails = 0;
  const failing = createHttp({
    fetch: async () => {
      fails += 1;
      return new Response("no", { status: 503 });
    },
    cacheDir: mkdtempSync(join(tmpdir(), "photo-http-")),
    contact: "test",
    sleep: async () => {},
    now: () => 0,
  });
  let stopped = false;
  try {
    await failing.text("https://example.test/b");
  } catch (error) {
    stopped = String(error).includes("stopped");
  }
  equal(stopped, true);
  equal(fails, 5);
  deepEqual(waits.filter((ms) => ms === 1000).length > 0, true);
});
