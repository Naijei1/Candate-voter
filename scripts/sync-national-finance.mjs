import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { inflateRawSync } from "node:zlib";

const STATES = new Set(["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]);
const SOURCE = "bulk weball26.zip cn26.zip ccl26.zip";
const BULK = "https://www.fec.gov/files/bulk-downloads/2026/weball26.zip";
const CCL = "https://www.fec.gov/files/bulk-downloads/2026/ccl26.zip";
const CN = "https://www.fec.gov/files/bulk-downloads/2026/cn26.zip";
const OUT = resolve(import.meta.dirname, "..", "data", "us-fec-totals.json");
const BARR = "S6KY00286";
const CLASS_STATES = JSON.parse(readFileSync(resolve(import.meta.dirname, "..", "data", "states.json"), "utf8")).CLASS_STATES;
const SENATE_2026 = new Set([...(CLASS_STATES["2"] ?? []), "FL", "OH"]);

function money(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function cents(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function day(value) {
  const text = String(value ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (!us) return null;
  return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
}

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

function fromBulk(line) {
  const item = line.split("|");
  const candidateId = String(item[0] ?? "");
  return {
    candidateId,
    name: String(item[1] ?? ""),
    party: String(item[4] ?? ""),
    state: String(item[18] ?? ""),
    office: candidateId.slice(0, 1),
    district: item[19] ? String(item[19]) : null,
    receipts: money(item[5]) ?? 0,
    disbursements: money(item[7]) ?? 0,
    cash: money(item[10]) ?? 0,
    through: day(item[27]),
  };
}

function keep(row) {
  if (!STATES.has(row.state) || (row.office !== "S" && row.office !== "H") || !row.candidateId) return false;
  if (row.office === "H" && row.receipts <= 0) return false;
  return true;
}

function unique(rows) {
  const byId = new Map();
  for (const row of rows) {
    const prev = byId.get(row.candidateId);
    if (!prev || row.receipts > prev.receipts) byId.set(row.candidateId, row);
  }
  return [...byId.values()];
}

function principalLinks(text) {
  const byCand = new Map();
  for (const line of text.split(/\n/).filter(Boolean)) {
    const [candidateId, year, , committeeId, , designation] = line.split("|");
    if (designation !== "P" || !candidateId || !committeeId) continue;
    if (candidateId[0] !== "H" && candidateId[0] !== "S") continue;
    const list = byCand.get(candidateId) ?? [];
    list.push({ committeeId, electionYear: Number(year) });
    byCand.set(candidateId, list);
  }
  return byCand;
}

function matchedPrincipal(links, committeeId) {
  if (!links?.length) return null;
  const pool = committeeId ? links.filter((row) => row.committeeId === committeeId) : links;
  if (!pool.length) return null;
  return pool.find((row) => row.electionYear === 2026) ?? pool[0];
}

function candidateMaster(text) {
  const byCand = new Map();
  for (const line of text.split(/\n/).filter(Boolean)) {
    const item = line.split("|");
    const candidateId = String(item[0] ?? "");
    const committeeId = String(item[9] ?? "");
    if (!candidateId || (candidateId[0] !== "H" && candidateId[0] !== "S")) continue;
    byCand.set(candidateId, { committeeId: committeeId || null, electionYear: Number(item[3]), status: String(item[8] ?? "") });
  }
  return byCand;
}

function committeeLinks(master, linkage) {
  const byCand = new Map();
  for (const candidateId of new Set([...master.keys(), ...linkage.keys()])) {
    const masterRow = master.get(candidateId);
    const masterCommittee = masterRow?.committeeId ?? null;
    const linkRow = matchedPrincipal(linkage.get(candidateId), masterCommittee);
    byCand.set(candidateId, {
      committeeId: masterCommittee ?? linkRow?.committeeId ?? null,
      cnYear: masterRow?.electionYear ?? null,
      cclYear: linkRow?.electionYear ?? null,
      cclPrincipal: Boolean(linkRow && (!masterCommittee || linkRow.committeeId === masterCommittee)),
      status: masterRow?.status || "",
    });
  }
  return byCand;
}

function year2026(row) {
  return row.cclYear === 2026 || row.cnYear === 2026;
}

function principal2026(row) {
  return row.cclPrincipal && row.cclYear === 2026;
}

function rank(row) {
  return (principal2026(row) ? 8 : 0) + (year2026(row) ? 4 : 0) + (row.status === "C" ? 2 : 0);
}

function pickSameOffice(list) {
  return [...list].sort((a, b) => rank(b) - rank(a) || b.receipts - a.receipts || a.candidateId.localeCompare(b.candidateId))[0];
}

function pickCommittee(list) {
  const principals = list.filter(principal2026);
  const contests = list.filter(year2026);
  const pool = principals.length ? principals : contests.length ? contests : list;
  const offices = new Set(pool.map((row) => row.office));
  if (offices.size === 1) return pickSameOffice(pool);
  const housePrincipal = pool.filter((row) => row.office === "H" && principal2026(row));
  const senatePrincipal = pool.filter((row) => row.office === "S" && principal2026(row));
  if (housePrincipal.length === 1 && senatePrincipal.length === 0) return housePrincipal[0];
  if (senatePrincipal.length === 1 && housePrincipal.length === 0) return senatePrincipal[0];
  if (housePrincipal.length && senatePrincipal.length) {
    throw new Error(`Ambiguous House and Senate principal links for committee ${pool[0].committeeId}: ${pool.map((row) => row.candidateId).join(", ")}`);
  }
  const senate2026 = pool.filter((row) => row.office === "S" && SENATE_2026.has(row.state));
  if (senate2026.length === 1) return senate2026[0];
  if (senate2026.length > 1) return pickSameOffice(senate2026);
  const senate = pool.filter((row) => row.office === "S");
  if (senate.length === 1) return senate[0];
  throw new Error(`Ambiguous House and Senate IDs for committee ${pool[0].committeeId}: ${pool.map((row) => row.candidateId).join(", ")}`);
}

function contestUp(row) {
  if (row.receipts <= 0) return false;
  if (!year2026(row)) return false;
  if (row.office === "S" && !SENATE_2026.has(row.state)) return false;
  return true;
}

function dedupeCommittees(rows, links) {
  const groups = new Map();
  for (const row of rows) {
    const link = links.get(row.candidateId);
    const committeeId = link?.committeeId ?? null;
    if (!committeeId) continue;
    const next = {
      ...row,
      committeeId,
      cnYear: link?.cnYear ?? null,
      cclYear: link?.cclYear ?? null,
      cclPrincipal: Boolean(link?.cclPrincipal),
      status: link?.status ?? "",
    };
    const list = groups.get(committeeId) ?? [];
    list.push(next);
    groups.set(committeeId, list);
  }
  const kept = [];
  for (const list of groups.values()) {
    const chosen = pickCommittee(list);
    if (contestUp(chosen)) kept.push(chosen);
  }
  return kept;
}

async function loadZip(url) {
  const response = await fetch(url, { headers: { "user-agent": "candate-voter" }, redirect: "follow" });
  if (!response.ok) throw new Error(`FEC bulk download returned HTTP ${response.status}`);
  return unzipFirst(Buffer.from(await response.arrayBuffer()));
}

async function loadBulk() {
  const [weball, ccl, cn] = await Promise.all([loadZip(BULK), loadZip(CCL), loadZip(CN)]);
  return { rows: weball.split(/\n/).filter(Boolean).map(fromBulk), links: committeeLinks(candidateMaster(cn), principalLinks(ccl)), sourceUrl: BULK };
}

function top(rows, office) {
  return rows.filter((row) => row.office === office).sort((a, b) => b.receipts - a.receipts || a.candidateId.localeCompare(b.candidateId)).slice(0, 10).map((row) => ({
    candidateId: row.candidateId,
    name: row.name,
    party: row.party,
    state: row.state,
    office: row.office,
    district: row.district,
    receipts: row.receipts,
    disbursements: row.disbursements,
    cash: row.cash,
    through: row.through,
  }));
}

if (!SOURCE.startsWith("bulk ")) throw new Error("National finance sync uses the official FEC 2026 all-candidates bulk file.");
const loaded = await loadBulk();
const kept = dedupeCommittees(unique(loaded.rows.filter(keep)), loaded.links);
if (kept.length === 0) throw new Error("No FEC campaign totals remained after filtering.");
const barr = kept.find((row) => row.candidateId === BARR) ?? loaded.rows.find((row) => row.candidateId === BARR);
if (!barr) throw new Error("Andy Barr totals are missing from the FEC source.");

const today = new Date().toISOString().slice(0, 10);
const through = kept.map((row) => row.through).filter((value) => value && value <= today).sort().at(-1) ?? null;
const payload = {
  retrievedAt: new Date().toISOString(),
  source: SOURCE,
  sourceUrl: loaded.sourceUrl,
  through,
  barrThrough: barr.through,
  sourceRows: kept.length,
  totals: {
    receipts: cents(kept.reduce((sum, row) => sum + row.receipts, 0)),
    disbursements: cents(kept.reduce((sum, row) => sum + row.disbursements, 0)),
    cash: cents(kept.reduce((sum, row) => sum + row.cash, 0)),
    campaigns: kept.length,
  },
  top: { senate: top(kept, "S"), house: top(kept, "H") },
  campaigns: kept.map((row) => ({ candidateId: row.candidateId, committeeId: row.committeeId, state: row.state, office: row.office, electionYear: 2026, receipts: row.receipts })),
};

writeFileSync(OUT, `${JSON.stringify(payload)}\n`);
process.stdout.write(`Wrote ${kept.length} campaigns through ${through} from ${loaded.sourceUrl}\n`);
