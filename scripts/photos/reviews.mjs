import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function readReviews(root) {
  const path = join(root, "data", "photo-reviews.json");
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, "utf8"));
}

export function fileKey(value) {
  let text = String(value ?? "").trim();
  try {
    text = decodeURIComponent(text);
  } catch {
    text = String(value ?? "").trim();
  }
  text = text.replace(/_/g, " ");
  text = text.replace(/^.*Special(?:%3A|:)FilePath(?:%2F|\/)/i, "");
  text = text.replace(/^.*\/wiki\//i, "");
  text = text.replace(/^(?:File:|File%3A)/i, "");
  return text.trim().toLowerCase();
}

export function reviewFor(reviews, key, wikidata, file) {
  const fileId = file ? fileKey(file) : "";
  const keys = [
    wikidata ? `${key}:${wikidata}` : null,
    fileId ? `${key}:${fileId}` : null,
    file ? `${key}:${file}` : null,
    key,
  ].filter(Boolean);
  for (const id of keys) {
    if (reviews[id]) return { id, ...reviews[id] };
  }
  return null;
}
