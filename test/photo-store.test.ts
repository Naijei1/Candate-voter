import { deepEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const store = JSON.parse(readFileSync("data/candidate-photos.json", "utf8")) as {
  version: number;
  photos: Record<string, Record<string, unknown>>;
  aliases: Record<string, string>;
};

test("photo store uses version 1 with sorted keys and valid aliases", () => {
  equal(store.version, 1);
  deepEqual(Object.keys(store.photos), [...Object.keys(store.photos)].sort());
  deepEqual(Object.keys(store.aliases), [...Object.keys(store.aliases)].sort());
  for (const [alias, key] of Object.entries(store.aliases)) {
    ok(store.photos[key], alias);
    equal(store.photos[alias], undefined);
    equal(store.aliases[key], undefined);
  }
  for (const [key, photo] of Object.entries(store.photos)) {
    equal(typeof photo.name, "string");
    equal(typeof photo.state, "string");
    equal(typeof photo.small, "string");
    equal(typeof photo.credit, "string");
    equal(typeof photo.author, "string");
    equal(typeof photo.license, "string");
    equal(typeof photo.sourceUrl, "string");
    equal(typeof photo.sourceDate, "string");
    ok(photo.identity && typeof photo.identity === "object", key);
    ok(photo.src === null || typeof photo.src === "string", key);
  }
});
