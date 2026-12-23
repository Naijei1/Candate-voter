import { deepEqual, equal, ok } from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const store = JSON.parse(readFileSync("data/candidate-photos.json", "utf8")) as {
  photos: Record<string, { src: string | null; small: string }>;
};

function walk(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).flatMap((file) => {
    const path = join(dir, file);
    return statSync(path).isFile() ? [path] : [];
  });
}

function sizeOf(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xc3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (kind === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") {
      const bits = buf.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  throw new Error(path);
}

test("photo files exist, are real images, and stay under 40 MB", () => {
  const referenced = new Set<string>();
  let total = 0;
  for (const photo of Object.values(store.photos)) {
    for (const href of [photo.src, photo.small]) {
      if (!href) continue;
      const path = join("public", href);
      const dim = sizeOf(path);
      ok(dim.width > 0 && dim.height > 0, path);
      referenced.add(path);
    }
    if (photo.src) {
      const full = sizeOf(join("public", photo.src));
      const small = sizeOf(join("public", photo.small));
      ok(small.width <= full.width && small.height <= full.height, photo.small);
    }
  }
  const files = walk("public/photos");
  for (const file of files) total += statSync(file).size;
  ok(total < 40 * 1024 * 1024, String(total));
  deepEqual(files.filter((file) => !referenced.has(file)).sort(), []);
});
