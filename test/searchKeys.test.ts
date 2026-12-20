import test from "node:test";
import { equal } from "node:assert/strict";
import { nextActive, keyIntent } from "../src/components/search/useSearchBox";
test("combobox navigation wraps and Escape closes before blurring", () => {
  equal(nextActive("ArrowDown", 3, 4), 0);
  equal(nextActive("ArrowUp", 0, 4), 3);
  equal(nextActive("ArrowUp", -1, 4), 3);
  equal(keyIntent("Escape", 0, true), "close");
  equal(keyIntent("Escape", -1, false), "blur");
  equal(keyIntent("Enter", 0, true), "select");
  equal(keyIntent("Enter", -1, true), "submit");
  equal(keyIntent("Home", 0, true), "native");
});
