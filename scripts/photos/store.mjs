import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export function emptyStore() {
  return { version: 1, photos: {}, aliases: {} };
}

export function readStore(root) {
  const path = join(root, "data", "candidate-photos.json");
  if (!existsSync(path)) return emptyStore();
  return JSON.parse(readFileSync(path, "utf8"));
}

function sortedObject(value) {
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return sortedObject(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, stable(item)])));
  return value;
}

export function normalizeStore(store) {
  const photos = {};
  for (const key of Object.keys(store.photos).sort()) photos[key] = stable(store.photos[key]);
  return { version: 1, photos, aliases: sortedObject(store.aliases ?? {}) };
}

function sameRecord(left, right) {
  if (!left || !right) return false;
  const a = { ...left, sourceDate: null };
  const b = { ...right, sourceDate: null };
  return JSON.stringify(stable(a)) === JSON.stringify(stable(b));
}

export function mergeRecord(store, key, record, aliases = []) {
  const current = store.photos[key];
  if (current?.locked) return false;
  const next = { ...record };
  if (sameRecord(current, next)) next.sourceDate = current.sourceDate;
  store.photos[key] = next;
  for (const alias of aliases) {
    if (!alias || alias === key) continue;
    store.aliases[alias] = key;
  }
  return !sameRecord(current, next);
}

export function writeStore(root, store) {
  const path = join(root, "data", "candidate-photos.json");
  const tmp = `${path}.tmp`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(tmp, `${JSON.stringify(normalizeStore(store), null, 2)}\n`);
  renameSync(tmp, path);
}

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).flatMap((file) => {
    const path = join(dir, file);
    return statSync(path).isFile() ? [path] : [];
  });
}

export function dropPhotoFiles(root, store, photo) {
  if (!photo || photo.locked) return;
  const keep = new Set();
  for (const row of Object.values(store.photos)) {
    for (const href of [row.src, row.small]) {
      if (href) keep.add(href);
    }
  }
  for (const href of [photo.src, photo.small]) {
    if (!href || keep.has(href) || href.includes("/photos/ky/")) continue;
    const path = join(root, "public", href);
    if (existsSync(path)) unlinkSync(path);
  }
}

export function prunePhotos(root, store) {
  const keep = new Set();
  for (const photo of Object.values(store.photos)) {
    for (const href of [photo.src, photo.small]) {
      if (href) keep.add(join(root, "public", href));
    }
  }
  for (const file of walk(join(root, "public", "photos"))) {
    if (keep.has(file)) continue;
    if (file.includes(`${join("public", "photos", "ky")}`)) continue;
    unlinkSync(file);
  }
}

export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(tmp, path);
}
