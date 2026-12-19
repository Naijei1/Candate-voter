import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountPanel } from "../src/components/site/AccountPanel";
import { FollowButton } from "../src/components/tv/client/Follow";
import assert from "node:assert/strict";
import test from "node:test";
import { isAdmin } from "../src/lib/auth/guards";
import { passwordError } from "../src/lib/auth/cognito";
import { MemoryVoterRepository } from "../src/lib/data/memory-repository";
import { followSortKey, userPartition } from "../src/lib/users/follows";

test("follow keys and password validation stay explicit", () => {
  assert.equal(userPartition("abc"), "USER#abc");
  assert.equal(followSortKey("jurisdiction", "KY"), "FOLLOW#jurisdiction#KY");
  assert.equal(passwordError("short"), "Use at least 12 characters.");
  assert.equal(passwordError("longenoughpassword"), "Use upper case, lower case, and a number.");
  assert.equal(passwordError("Longenough12"), null);
});

test("watchlist can remove follows and separately update email alerts", () => {
  Object.assign(globalThis, { React });
  const targetId = "2026-senate-KY";
  const label = "Kentucky Senate";
  const html = renderToStaticMarkup(React.createElement(AccountPanel, { email: "voter@example.org", states: {}, follows: [{ userId: "abc", targetType: "race", targetId, label, createdAt: "2026-11-01T00:00:00Z" }], emailEnabled: false, loadError: false }));
  assert.match(html, /href="\/races\/2026-senate-KY"/);
  assert.match(html, /aria-label="Remove Kentucky Senate"/);
  assert.match(html, /aria-pressed="false"[^>]*>Email me about what I follow/);
  const follow = renderToStaticMarkup(React.createElement(FollowButton, { id: targetId, name: label }));
  assert.match(follow, /aria-pressed="false"/);
  assert.match(follow, />Follow</);
});

test("admin review requires the exact Cognito admin group", () => {
  const matchingEmail = { email: "owner@example.com" };
  assert.equal(isAdmin({ groups: ["admin", "us-east-1_xxx_Google"] }), true);
  assert.equal(isAdmin({ groups: ["us-east-1_xxx_Google", "Admin"] }), false);
  assert.equal(isAdmin({ ...matchingEmail, groups: [] }), false);
  assert.equal(isAdmin(matchingEmail as { email: string; groups?: string[] }), false);
});

test("correction reports list newest first", async () => {
  const repo = new MemoryVoterRepository();
  await repo.saveCorrection({ correctionId: "old", raceId: "2026-senate-KY", candidateId: null, note: "Earlier", status: "new", statusLog: [], createdAt: "2026-10-01T00:00:00.000Z" });
  await repo.saveCorrection({ correctionId: "new", raceId: null, candidateId: "S2KY00012", note: "Later", status: "new", statusLog: [], createdAt: "2026-10-02T00:00:00.000Z" });
  const listed = await repo.listCorrections(1);
  assert.equal(listed.length, 1);
  assert.equal(listed[0]?.correctionId, "new");
});
