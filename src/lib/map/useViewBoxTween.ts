import { useLayoutEffect, useRef, type RefObject } from "react";
import { easeInOutCubic, lerpBox, viewBoxString, type Box } from "./viewbox";

export const reducedMotion = () =>
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export function stepTween(from: Box, to: Box, elapsed: number, ms = 400) {
  return lerpBox(from, to, easeInOutCubic(Math.min(1, elapsed / ms)));
}
export function tween(from: Box, to: Box, paint: (box: Box) => void, done: () => void, ms = 400) {
  if (!ms || reducedMotion() || viewBoxString(from) === viewBoxString(to)) {
    paint(to);
    done();
    return;
  }
  const start = performance.now();
  let frame = requestAnimationFrame(step);
  function step(now: number) {
    const elapsed = Math.max(0, now - start);
    paint(stepTween(from, to, elapsed, ms));
    if (elapsed < ms) frame = requestAnimationFrame(step);
    else done();
  }
  return () => cancelAnimationFrame(frame);
}

export function useViewBoxTween(
  svg: RefObject<SVGSVGElement | null>,
  target: Box,
  done: () => void,
  ms = 400,
) {
  const current = useRef(target);
  useLayoutEffect(
    () =>
      tween(
        current.current,
        target,
        (box) => {
          current.current = box;
          svg.current?.setAttribute("viewBox", viewBoxString(box));
        },
        done,
        ms,
      ),
    [svg, target, done, ms],
  );
}
