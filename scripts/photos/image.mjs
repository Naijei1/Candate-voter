import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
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
  return pipeline.clone().resize(width, height, { fit: "fill" }).webp({ quality, effort: 4 }).toBuffer();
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
  const crop = cropOverride ?? cropBox(width, height);
  if (crop.width < 160 || crop.height < 200) return null;
  const cropped = rotated.extract(crop);
  const smallBuf = await encode(cropped, 160, 200, quality);
  const fullOk = crop.width >= 320 && crop.height >= 400;
  const fullW = fullOk ? Math.min(480, crop.width) : 0;
  const fullH = fullOk ? Math.round(fullW * 5 / 4) : 0;
  const fullBuf = fullOk && fullH <= crop.height ? await encode(cropped, fullW, fullH, quality) : null;
  const small = `/photos/people/sm/${key}-${hash8}.webp`;
  const src = fullBuf ? `/photos/people/${key}-${hash8}.webp` : null;
  return { hash, hash8, small, src, smallBuf, fullBuf, crop };
}

export function writePortrait(root, rendered) {
  const smallPath = join(root, "public", rendered.small);
  mkdirSync(dirname(smallPath), { recursive: true });
  writeFileSync(smallPath, rendered.smallBuf);
  if (rendered.src && rendered.fullBuf) {
    const fullPath = join(root, "public", rendered.src);
    mkdirSync(dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, rendered.fullBuf);
  }
}
