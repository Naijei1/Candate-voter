import { inflateRawSync } from "node:zlib";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { writeJson } from "./store.mjs";

const CN = "https://www.fec.gov/files/bulk-downloads/2026/cn26.zip";
const STATES = new Set(["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]);

function unzipFirst(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (view.getUint32(0, true) !== 0x04034b50) throw new Error("FEC bulk file is not a ZIP archive.");
  const method = view.getUint16(8, true);
  const compressed = view.getUint32(18, true);
  const nameLen = view.getUint16(26, true);
  const extraLen = view.getUint16(28, true);
  const start = 30 + nameLen + extraLen;
  const packed = buffer.subarray(start, start + compressed);
  if (method === 0) return packed.toString("utf8");
  if (method === 8) return inflateRawSync(packed).toString("utf8");
  throw new Error(`Unsupported ZIP method ${method}.`);
}

export function parseCandidateMaster(text) {
  const rows = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const item = line.split("|");
    const candidateId = String(item[0] ?? "");
    const state = String(item[4] ?? "");
    const office = String(item[5] ?? candidateId.slice(0, 1));
    const year = String(item[3] ?? "");
    if (!candidateId || !STATES.has(state) || (office !== "H" && office !== "S") || year !== "2026") continue;
    rows.push({
      candidateId,
      fecName: String(item[1] ?? ""),
      party: String(item[2] ?? ""),
      year,
      state,
      office,
      district: String(item[6] ?? "") || null,
      incumbent: String(item[7] ?? "") === "I",
    });
  }
  return rows;
}

function cachePath(root) {
  return join(root, ".cache", "photo-sync", "fec-people.json");
}

export function readCachedFecPeople(root) {
  const path = cachePath(root);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8"));
}

export async function loadFecPeople(root, http, refresh = false) {
  const cached = readCachedFecPeople(root);
  if (cached?.rows?.length && !refresh) return cached.rows;
  const buf = await http.buffer(CN);
  const rows = parseCandidateMaster(unzipFirst(buf));
  writeJson(cachePath(root), { retrievedAt: new Date().toISOString().slice(0, 10), rows });
  return rows;
}

function officeholderFecIds(root) {
  const path = join(root, "data", "us-congressional-officeholders.json");
  if (!existsSync(path)) return new Set();
  const data = JSON.parse(readFileSync(path, "utf8"));
  const members = Array.isArray(data) ? data : data.members ?? [];
  return new Set(members.flatMap((row) => row.fecIds ?? []).filter(Boolean));
}

export function campaignPeople(root, fecRows = []) {
  const totals = JSON.parse(readFileSync(join(root, "data", "us-fec-totals.json"), "utf8")).campaigns;
  const byId = new Map(fecRows.map((row) => [row.candidateId, row]));
  const holders = fecRows.length ? null : officeholderFecIds(root);
  return totals.map((row) => {
    const fec = byId.get(row.candidateId);
    return {
      candidateId: row.candidateId,
      state: row.state,
      office: row.office,
      district: fec?.district ?? null,
      receipts: row.receipts ?? 0,
      fecName: fec?.fecName ?? row.candidateId,
      incumbent: fec ? Boolean(fec.incumbent) : Boolean(holders?.has(row.candidateId)),
      inTotals: true,
    };
  }).sort((a, b) => b.receipts - a.receipts || a.candidateId.localeCompare(b.candidateId));
}

export function extraFilers(fecRows, campaignIds) {
  return fecRows.filter((row) => !campaignIds.has(row.candidateId)).map((row) => ({
    candidateId: row.candidateId,
    state: row.state,
    office: row.office,
    district: row.district,
    receipts: 0,
    fecName: row.fecName,
    incumbent: row.incumbent,
    inTotals: false,
  })).sort((a, b) => a.candidateId.localeCompare(b.candidateId));
}
