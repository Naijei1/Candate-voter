import assert from "node:assert/strict";
import test from "node:test";
import { accountRoute } from "../src/lib/api/account-route";

test("account writes reject malformed JSON and log unexpected failures", async t => {
  const log = t.mock.method(console, "error", () => {});
  const write = accountRoute("savePreferences", async () => {
    throw new Error("write failed");
  }, true, async () => ({ sub: "test" }));
  const request = (body: string) => new Request("https:account.example", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body,
  });
  assert.equal((await write(request("{"))).status, 400);
  assert.equal(log.mock.callCount(), 0);
  assert.equal((await write(request("{}"))).status, 503);
  assert.match(String(log.mock.calls[0].arguments), /savePreferences.*write failed/);
});
