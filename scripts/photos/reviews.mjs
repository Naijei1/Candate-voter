import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function readReviews(root) {
  const path = join(root, "data", "photo-reviews.json");
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, "utf8"));
}

export function reviewFor(reviews, key, wikidata, file) {
  const keys = [
    wikidata ? `${key}:${wikidata}` : null,
    file ? `${key}:${file}` : null,
    key,
  ].filter(Boolean);
  for (const id of keys) {
    if (reviews[id]) return { id, ...reviews[id] };
  }
  return null;
}

export function fileKey(value) {
  return String(value ?? "").replace(/^.*(?:Special:FilePath\/|\/wiki\/|File:)/i, "").replace(/_/g, " ").toLowerCase();
}
