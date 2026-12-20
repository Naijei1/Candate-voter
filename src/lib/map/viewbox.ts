export type Box = { x: number; y: number; w: number; h: number };
export function parseViewBox(value: string): Box {
  const [x, y, w, h] = value
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  return { x, y, w, h };
}

export function bboxOfPath(path: string): Box {
  const tokens = path.match(/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?|[a-z]/gi) ?? [];
  let x = 0,
    y = 0,
    startX = 0,
    startY = 0,
    left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  let command = "",
    index = 0;
  function include(a: number, b: number) {
    left = Math.min(left, a);
    top = Math.min(top, b);
    right = Math.max(right, a);
    bottom = Math.max(bottom, b);
  }
  const read = () => Number(tokens[index++]);
  while (index < tokens.length) {
    if (/^[a-z]$/i.test(tokens[index])) command = tokens[index++];
    const type = command.toUpperCase();
    const dx = type === command ? 0 : x,
      dy = type === command ? 0 : y;
    if (type === "Z") {
      x = startX;
      y = startY;
      command = "";
    } else if (type === "H") x = dx + read();
    else if (type === "V") y = dy + read();
    else if (type === "A") {
      const radius = read(),
        vertical = read();
      read();
      const large = read(),
        sweep = read(),
        endX = dx + read(),
        endY = dy + read();
      if (radius !== vertical) throw Error("Expected a circular icon arc");
      const halfX = (endX - x) / 2,
        halfY = (endY - y) / 2;
      const distance = Math.hypot(halfX, halfY);
      if (distance && radius) {
        const r = Math.max(radius, distance);
        const shift = ((large === sweep ? -1 : 1) * Math.sqrt(r * r - distance * distance)) / distance;
        const cx = x + halfX - halfY * shift,
          cy = y + halfY + halfX * shift;
        const start = Math.atan2(y - cy, x - cx);
        const turn = 2 * Math.PI;
        const travel = (angle: number) => ((sweep ? 1 : -1) * (angle - start) + turn) % turn;
        const extent = travel(Math.atan2(endY - cy, endX - cx));
        for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          if (travel(angle) <= extent) include(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
        }
      }
      x = endX;
      y = endY;
    } else {
      if (!command || !"MLCQST".includes(type)) throw Error("Unsupported path");
      if (type === "C") include(dx + read(), dy + read());
      if ("CQS".includes(type)) include(dx + read(), dy + read());
      x = dx + read();
      y = dy + read();
      if (type === "M") {
        startX = x;
        startY = y;
        command = command === "M" ? "L" : "l";
      }
    }
    include(x, y);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function fitBox(box: Box, aspect: number, pad = 0.12, minSize = 0): Box {
  let w = Math.max(box.w * (1 + 2 * pad), minSize);
  let h = Math.max(box.h * (1 + 2 * pad), minSize);
  if (w / h < aspect) w = h * aspect;
  else h = w / aspect;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}
export function lerpBox(a: Box, b: Box, t: number): Box {
  if (t === 1) return b;
  const mix = (key: keyof Box) => a[key] + (b[key] - a[key]) * t;
  return { x: mix("x"), y: mix("y"), w: mix("w"), h: mix("h") };
}
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - 4 * (1 - t) ** 3);
export const viewBoxString = ({ x, y, w, h }: Box) => [x, y, w, h].join(" ");
