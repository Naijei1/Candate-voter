import { deepEqual } from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const store = JSON.parse(readFileSync("data/candidate-photos.json", "utf8")) as {
  photos: Record<string, { src: string | null; small: string; sourceHash: string | null; sourceUrl: string; identity: { wikidata?: string } }>;
};

function unique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

test("photo hashes, files, and Wikidata IDs are unique", () => {
  const photos = Object.values(store.photos);
  const hashes = photos.map((photo) => photo.sourceHash).filter((value): value is string => Boolean(value));
  const files = photos.flatMap((photo) => [photo.src, photo.small].filter((value): value is string => Boolean(value)));
  const commons = photos.map((photo) => photo.sourceUrl).filter((url) => url.includes("commons.wikimedia.org"));
  const wikidata = photos.map((photo) => photo.identity.wikidata).filter((value): value is string => Boolean(value));
  deepEqual(unique(hashes), [...hashes].sort());
  deepEqual(unique(files), [...files].sort());
  deepEqual(unique(commons), [...commons].sort());
  deepEqual(unique(wikidata), [...wikidata].sort());
});
