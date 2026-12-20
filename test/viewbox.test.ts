import test from "node:test";
import { deepEqual, equal } from "node:assert/strict";
import { bboxOfPath, parseViewBox, fitBox, lerpBox, easeInOutCubic } from "../src/lib/map/viewbox";
import { stateRegions } from "../src/lib/geo";

test("absolute, relative and closed subpaths", () => {
  const box = { x: 2, y: 3, w: 10, h: 8 };
  deepEqual(bboxOfPath("M2 3 H12 V11 L2 11 Z"), box);
  deepEqual(bboxOfPath("m2 3h10v8l-10 0z m1 1 q1 0 2 2 c1 1 3 1 4 2"), box);
  for (const row of stateRegions().regions) {
    const bounds = bboxOfPath(row.d);
    equal(bounds.w > 0 && bounds.h > 0, true, row.id);
  }
});
test("fit, interpolate and ease the viewBox", () => {
  const full = parseViewBox("0 0 960 600");
  const tiny = fitBox({ x: 4, y: 6, w: 2, h: 1 }, 1.6, 0.12, 60);
  equal(tiny.h, 60);
  equal(tiny.w / tiny.h, 1.6);
  equal(tiny.x + tiny.w / 2, 5);
  deepEqual(lerpBox(full, tiny, 0), full);
  deepEqual(lerpBox(full, tiny, 1), tiny);
  deepEqual([0, 0.5, 1].map(easeInOutCubic), [0, 0.5, 1]);
});
