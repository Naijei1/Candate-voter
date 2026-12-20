import test from "node:test";
import { equal, deepEqual } from "node:assert/strict";
import { stepTween, tween } from "../src/lib/map/useViewBoxTween";
test("tween schedules only when motion is allowed", (t) => {
  let matches = true,
    frames = 0;
  Object.assign(globalThis, { matchMedia: () => ({ matches }), requestAnimationFrame: () => ++frames });
  t.after(() => {
    for (const key of ["matchMedia", "requestAnimationFrame"]) Reflect.deleteProperty(globalThis, key);
  });
  const from = { x: 0, y: 0, w: 100, h: 100 },
    to = { x: 40, y: 40, w: 20, h: 20 };
  deepEqual(stepTween(from, to, 200), { x: 20, y: 20, w: 60, h: 60 });
  let current = from;
  tween(
    from,
    to,
    (box) => (current = box),
    () => {},
  );
  equal(current, to);
  equal(frames, 0);
  matches = false;
  tween(
    from,
    to,
    () => {},
    () => {},
  );
  equal(frames, 1);
});
