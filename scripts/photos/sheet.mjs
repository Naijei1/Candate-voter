import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

function escape(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function writeContactSheets(root, store, outDir, options = {}) {
  mkdirSync(outDir, { recursive: true });
  const rows = Object.entries(store.photos)
    .filter(([, photo]) => photo.identity?.method === "name-state-role")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, photo]) => ({ key, photo }));
  const pageSize = options.pageSize ?? 60;
  const cols = 6;
  const cellW = 220;
  const cellH = 280;
  const paths = [];
  const pages = Math.max(1, Math.ceil(rows.length / pageSize) || 1);
  for (let page = 0; page < pages; page += 1) {
    const slice = rows.slice(page * pageSize, (page + 1) * pageSize);
    const width = cols * cellW;
    const height = Math.max(1, Math.ceil(Math.max(slice.length, 1) / cols)) * cellH;
    const composites = [];
    for (const [index, row] of slice.entries()) {
      const left = (index % cols) * cellW;
      const top = Math.floor(index / cols) * cellH;
      const file = join(root, "public", row.photo.small);
      const portrait = await sharp(readFileSync(file)).resize(160, 200).png().toBuffer();
      composites.push({ input: portrait, left: left + 30, top: top + 8 });
      const fec = row.photo.identity?.fecIds?.[0] ?? row.key;
      const evidence = (row.photo.identity?.evidence ?? []).slice(0, 3).join(" · ");
      const label = `${row.photo.name}\n${row.photo.state} · ${fec}\n${evidence}`.slice(0, 180);
      const svg = Buffer.from(`<svg width="${cellW}" height="64"><text x="8" y="16" font-size="12" font-family="sans-serif" fill="#111">${escape(row.photo.name)}</text><text x="8" y="32" font-size="11" font-family="sans-serif" fill="#333">${escape(`${row.photo.state} · ${fec}`)}</text><text x="8" y="48" font-size="10" font-family="sans-serif" fill="#333">${escape(evidence.slice(0, 42))}</text></svg>`);
      composites.push({ input: svg, left, top: top + 212 });
      void label;
    }
    const image = sharp({ create: { width, height, channels: 3, background: "#f4f1ea" } }).composite(composites);
    const name = page === 0 ? "candidates-name-matches-sheet.png" : `candidates-name-matches-sheet-${page + 1}.png`;
    const path = join(outDir, name);
    writeFileSync(path, await image.png().toBuffer());
    paths.push(path);
  }
  if (!rows.length) {
    const path = join(outDir, "candidates-name-matches-sheet.png");
    writeFileSync(path, await sharp({ create: { width: 640, height: 120, channels: 3, background: "#f4f1ea" } }).png().toBuffer());
    return [path];
  }
  return paths;
}
