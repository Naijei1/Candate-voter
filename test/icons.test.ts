import test from "node:test";
import assert from "node:assert/strict";
import icons from "../data/icons.json";
import { bboxOfPath } from "../src/lib/map/viewbox";
test("all icon coordinates stay inside their viewBox", () => {
  for (const [name, path] of Object.entries(icons)) {
    const { x, y, w, h } = bboxOfPath(path);
    assert(x >= 0 && y >= 0 && x + w <= 24 && y + h <= 24, name);
  }
  assert.deepEqual(bboxOfPath(icons.search), { x: 4, y: 4, w: 16, h: 16 });
  assert.match(icons.search, /M15.2 15.2 20 20$/);
  assert.match(icons.share, /M8.2 10.8 15.8 6.4M8.2 13.2l7.6 4.4/);
  assert.match(icons.ballot, /M9 12l2 2 4-4$/);
});
