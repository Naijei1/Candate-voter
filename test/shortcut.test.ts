import test from "node:test";
import { equal } from "node:assert/strict";
import { isSearchShortcut } from "../src/lib/search/shortcut";
test("slash protects editing while command and control K are global", () => {
  const event = { key: "/", metaKey: false, ctrlKey: false, target: { tagName: "INPUT" } as HTMLElement };
  equal(isSearchShortcut(event), false);
  equal(isSearchShortcut({ ...event, target: null }), true);
  equal(isSearchShortcut({ ...event, key: "k" }), false);
  equal(isSearchShortcut({ ...event, key: "K", metaKey: true }), true);
  equal(isSearchShortcut({ ...event, key: "k", ctrlKey: true }), true);
});
