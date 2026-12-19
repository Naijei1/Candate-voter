import { deepEqual, doesNotMatch, equal, ok } from "node:assert/strict";
import test from "node:test";
import copy from "../data/copy.json";
import { updateNewsFeed } from "../src/lib/api";
import { CHAT_SYSTEM_PROMPT } from "../src/lib/chat";

test("chat prompt includes the government-only refusal and resolves every token", () => {
  ok(CHAT_SYSTEM_PROMPT.includes(copy.chat.scope));
  doesNotMatch(CHAT_SYSTEM_PROMPT, /\$\{|\{(?:state|districts|scope)\}/);
});

test("invalid news feed bodies cannot overwrite saved choices", async () => {
  for (const body of ["{", "null", "42", '"text"', "true", "[]"]) {
    const request = new Request("https://example.org/api/news/feed", { method: "PUT", body });
    const writes: unknown[] = [];
    const response = await updateNewsFeed(request, "user", async (_, feed) => {
      writes.push(feed);
    });
    equal(response.status, 400, body);
    deepEqual(await response.json(), { reason: "bad_request" });
    deepEqual(writes, []);
  }
});
