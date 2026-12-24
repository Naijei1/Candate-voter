import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";

export function sourceHash(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export function isWide(width, height) {
  return width > height;
}

function cropBox(width, height) {
  const target = 4 / 5;
  if (width / height > target) {
    const cropW = Math.round(height * target);
    return { left: Math.max(0, Math.round((width - cropW) / 2)), top: 0, width: cropW, height };
  }
  const cropH = Math.round(width / target);
  return { left: 0, top: 0, width, height: Math.min(height, cropH) };
}

async function encode(pipeline, width, height, quality) {
  return pipeline.clone().resize(width, height, { fit: "cover", position: "centre" }).webp({ quality, effort: 4 }).toBuffer();
}

function boundedCrop(crop, width, height) {
  if (!crop) return null;
  const left = Math.round(Number(crop.left));
  const top = Math.round(Number(crop.top));
  const cropW = Math.round(Number(crop.width));
  const cropH = Math.round(Number(crop.height));
  if (![left, top, cropW, cropH].every(Number.isFinite)) return null;
  if (left < 0 || top < 0 || cropW < 160 || cropH < 200) return null;
  if (left + cropW > width || top + cropH > height) return null;
  return { left, top, width: cropW, height: cropH };
}

function fourFive(crop) {
  const target = 4 / 5;
  if (Math.abs(crop.width / crop.height - target) < 0.01) return crop;
  if (crop.width / crop.height > target) {
    const nextW = Math.round(crop.height * target);
    return { left: crop.left + Math.max(0, Math.round((crop.width - nextW) / 2)), top: crop.top, width: nextW, height: crop.height };
  }
  const nextH = Math.round(crop.width / target);
  return { left: crop.left, top: crop.top, width: crop.width, height: Math.min(crop.height, nextH) };
}

export async function renderPortrait(buffer, key, quality = 72, cropOverride = null, cropWide = false) {
  const hash = sourceHash(buffer);
  const hash8 = hash.slice(0, 8);
  const rotated = sharp(buffer, { failOn: "none" }).rotate();
  const meta = await rotated.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < 160 || height < 200) return null;
  if (!cropOverride && !cropWide && isWide(width, height)) return { wide: true, hash, hash8 };
  const raw = cropOverride ? boundedCrop(cropOverride, width, height) : cropBox(width, height);
  if (!raw) return null;
  const crop = fourFive(raw);
  if (crop.width < 160 || crop.height < 200) return null;
  if (crop.left + crop.width > width || crop.top + crop.height > height) return null;
  const cropped = rotated.extract(crop);
  const smallBuf = await encode(cropped, 160, 200, quality);
  const fullOk = crop.width >= 320 && crop.height >= 400;
  const fullW = fullOk ? Math.min(480, crop.width) : 0;
  const fullH = fullOk ? Math.round(fullW * 5 / 4) : 0;
  const fullBuf = fullOk && fullH <= crop.height ? await encode(cropped, fullW, fullH, quality) : null;
  const tag = cropOverride ? `-c${crop.left}-${crop.top}-${crop.width}-${crop.height}` : "";
  const small = `/photos/people/sm/${key}-${hash8}${tag}.webp`;
  const src = fullBuf ? `/photos/people/${key}-${hash8}${tag}.webp` : null;
  return { hash, hash8, small, src, smallBuf, fullBuf, crop };
}

export function writePortrait(root, rendered) {
  const smallPath = join(root, "public", rendered.small);
  mkdirSync(dirname(smallPath), { recursive: true });
  if (!existsSync(smallPath)) writeFileSync(smallPath, rendered.smallBuf);
  if (rendered.src && rendered.fullBuf) {
    const fullPath = join(root, "public", rendered.src);
    mkdirSync(dirname(fullPath), { recursive: true });
    if (!existsSync(fullPath)) writeFileSync(fullPath, rendered.fullBuf);
  }
}
