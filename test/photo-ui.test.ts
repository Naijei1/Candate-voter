import { deepEqual } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const banned = ["candidate-photos.json", "photo-reviews.json", "ky-photos.json", "@/lib/photos", "./photos", "../photos", "../../lib/photos"];

function clientFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).flatMap((file) => {
    if (!/\.(tsx?|jsx?)$/.test(file)) return [];
    const path = join(dir, file);
    const text = readFileSync(path, "utf8");
    return text.includes("\"use client\"") || path.includes("/client/") ? [path] : [];
  });
}

test("client files do not import the photo store", () => {
  const hits = clientFiles("src").flatMap((path) => {
    const text = readFileSync(path, "utf8");
    return banned.filter((item) => text.includes(item)).map((item) => `${path} ${item}`);
  });
  deepEqual(hits, []);
});

test("server runtime code does not read public photos from disk", () => {
  const hits = readdirSync("src", { recursive: true, encoding: "utf8" }).flatMap((file) => {
    if (!/\.(tsx?|jsx?)$/.test(file)) return [];
    const path = join("src", file);
    const text = readFileSync(path, "utf8");
    return /public\/photos|photos\/people/.test(text) && /readFileSync|from ["']node:fs["']|from ["']fs["']/.test(text) ? [path] : [];
  });
  deepEqual(hits, []);
});
