import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_TABLE_NAME, createDynamoRepository, tableNameFromEnv } from "../src/lib/data/repository";

test("table name defaults to candate-voter when unset or blank", () => { assert.equal(DEFAULT_TABLE_NAME, "candate-voter"); assert.equal(tableNameFromEnv({}), "candate-voter"); assert.equal(tableNameFromEnv({ CANDATE_TABLE_NAME: undefined }), "candate-voter"); assert.equal(tableNameFromEnv({ CANDATE_TABLE_NAME: "   " }), "candate-voter"); });

test("an explicit table name is trimmed and used as-is", () => { assert.equal(tableNameFromEnv({ CANDATE_TABLE_NAME: "  other-table  " }), "other-table"); });

test("repository creation does not require CANDATE_TABLE_NAME", () => {
  const previous = process.env.CANDATE_TABLE_NAME;
  delete process.env.CANDATE_TABLE_NAME;
  try { const repo = createDynamoRepository(); assert.equal(typeof repo.getRace, "function"); assert.equal(tableNameFromEnv(), "candate-voter"); } finally { if (previous === undefined) delete process.env.CANDATE_TABLE_NAME; else process.env.CANDATE_TABLE_NAME = previous; }
});
