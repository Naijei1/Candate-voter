import assert from "node:assert/strict";
import test from "node:test";
import { retry } from "../src/lib/core/async";
import { numberFromEnv } from "../src/lib/core/env";
import { fetchJson, HttpError } from "../src/lib/core/http";
import { pageMeta } from "../src/lib/core/meta";
import { httpsUrl, upgradeHttpUrl } from "../src/lib/core/text";
import { cases } from "./harness";

cases("positive numeric settings", [ [" 15.9 ", 15], ["", undefined], ["Infinity", undefined], ["0", undefined], ["-1", undefined] ], ([value, expected]) => assert.equal(numberFromEnv(value), expected));

test("public links require HTTPS while the Congress importer upgrades HTTP", () => { const source = "http://example.org/member"; assert.equal(httpsUrl(source), null); assert.equal(upgradeHttpUrl(source), "https://example.org/member"); assert.equal(upgradeHttpUrl("file:///tmp/member"), null); });

test("an HTTP retry preserves the response error and stops at its budget", async () => {
  const waits: number[] = [];
  let requests = 0;
  await assert.rejects(
    retry( () => fetchJson("https://example.org", { fetchImpl: async () => { requests++; return Response.json({ message: "Try   later" }, { status: 503 }); } }), { tries: 3, backoff: (attempt) => attempt * 100, sleep: async (ms) => { waits.push(ms); } } ),
    (error) => error instanceof HttpError && error.status === 503 && error.message === "HTTP 503: Try later",
  );
  assert.equal(requests, 3);
  assert.deepEqual(waits, [100, 200]);
});

test("canonical paths preserve page-specific metadata", () => { const metadata = pageMeta({ path: "/states/ky", title: "Kentucky", robots: { index: false } }); assert.equal(metadata.alternates?.canonical, "/states/ky"); assert.deepEqual(metadata.robots, { index: false }); assert.equal(metadata.title, "Kentucky"); });
