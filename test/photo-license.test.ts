import { ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const allowed = new Set(["Public domain", "CC0", "CC BY 2.0", "CC BY 2.5", "CC BY 3.0", "CC BY 4.0", "CC BY-SA 2.0", "CC BY-SA 2.5", "CC BY-SA 3.0", "CC BY-SA 4.0"]);
const store = JSON.parse(readFileSync("data/candidate-photos.json", "utf8")) as {
  photos: Record<string, { author: string; credit: string; license: string; licenseUrl: string | null; sourceUrl: string }>;
};

test("photo licenses are allowed and credited", () => {
  for (const [key, photo] of Object.entries(store.photos)) {
    ok(allowed.has(photo.license), `${key} ${photo.license}`);
    ok(photo.author && photo.credit && photo.sourceUrl, key);
    if (photo.license.startsWith("CC")) ok(photo.licenseUrl, key);
    ok(!/campaign website/i.test(`${photo.license} ${photo.credit} ${photo.author}`), key);
  }
});
