import assert from "node:assert/strict";
import test from "node:test";
import { defineIngest } from "../src/lib/ingest/define-ingest";

test("a transient batch failure retries before the page checkpoint", async () => {
  const events: string[] = [];
  const metrics = await defineIngest({
    pages: [[1, 2, 3], [4]],
    rows: page => page,
    batchSize: 2,
    maxPages: 1,
    retryWrites: {
      tries: 2,
      backoff: attempt => attempt * 100,
      sleep: async ms => { events.push(`wait ${ms}`); },
    },
    async writeBatch(batch) {
      events.push(batch.join(","));
      if (events.length === 1) throw new Error("retry");
    },
    async checkpoint() {
      events.push("saved");
    },
  });
  assert.deepEqual(events, ["1,2", "wait 100", "1,2", "3", "saved"]);
  assert.deepEqual(metrics, { pages: 1, rows: 3, batches: 2, partial: false });
});

test("a failed page leaves the previous checkpoint intact", async () => {
  let cursor = 0;
  await assert.rejects(defineIngest({
    pages: [1, 2],
    rows: page => [page],
    async writeBatch([row]) {
      if (row === 2) throw new Error("write failed");
    },
    async checkpoint(page) {
      cursor = page;
    },
  }), /write failed/);
  assert.equal(cursor, 1);
});
