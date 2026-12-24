import { fold } from "./match.mjs";
import { fileKey, reviewFor } from "./reviews.mjs";
import { dropPhotoFiles } from "./store.mjs";

export function fatal(error) {
  const text = String(error);
  return text.includes("stopped") || text.includes("maxlag") || text.includes("offline") || text.includes("backoff");
}

export function groupPhoto(file) {
  return /\b(group photo|crowd|family portrait)\b/i.test(`${file?.title ?? ""} ${file?.description ?? ""}`);
}

export function dropUnlocked(root, store, key, dryRun) {
  const photo = store.photos[key];
  if (!photo || photo.locked) return;
  delete store.photos[key];
  for (const [alias, target] of Object.entries(store.aliases)) {
    if (target === key) delete store.aliases[alias];
  }
  if (!dryRun) dropPhotoFiles(root, store, photo);
}

export function samePhotoName(left, right) {
  const a = fold(left);
  const b = fold(right);
  return Boolean(a) && a === b;
}

export function reviewAmong(reviews, keys, wikidata, file) {
  for (const key of keys.filter(Boolean)) {
    const review = reviewFor(reviews, key, wikidata, file);
    if (review) return review;
  }
  return null;
}

export function heldReview(reviews, keys, photo) {
  return reviewAmong(reviews, keys, photo?.identity?.wikidata, photo?.sourceUrl)
    ?? reviewAmong(reviews, keys, photo?.identity?.wikidata, photo?.imageSourceUrl);
}

export function rejectedEntity(reviews, keys, entity) {
  return reviewAmong(reviews, keys, entity?.id, entity?.image)?.decision === "reject";
}

export function approvedQueued(reviews, keys, queued) {
  for (const row of queued ?? []) {
    const review = reviewAmong(reviews, keys, row.entity.id, row.entity.image);
    if (review?.decision === "approve" && review.file) return { match: row, review };
  }
  return null;
}

export function photoImageChanged(photo, image) {
  if (!photo || !image) return false;
  const next = fileKey(image);
  return next !== fileKey(photo.sourceUrl) && next !== fileKey(photo.imageSourceUrl);
}

export function approvedReplacement(review, photo) {
  return Boolean(review?.decision === "approve" && review.file && photoImageChanged(photo, review.file));
}
