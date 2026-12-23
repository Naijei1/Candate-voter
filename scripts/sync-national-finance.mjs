import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const STATES = new Set(["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]);
const API = "https://api.open.fec.gov/v1/candidates/totals/";
const BULK = "https://www.fec.gov/files/bulk-downloads/2026/candidate_summary_2026.csv";
const OUT = resolve(import.meta.dirname, "..", "data", "us-fec-totals.json");
const BARR = "S6KY00286";
const BARR_STORED = 12476747.89;

function money(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function day(value) {
  const text = String(value ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (!us) return null;
  return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const header = rows.shift() ?? [];
  return rows.filter((item) => item.some((value) => value)).map((item) => Object.fromEntries(header.map((key, index) => [key, item[index] ?? ""])));
}

function keep(row) {
  return STATES.has(row.state) && (row.office === "S" || row.office === "H") && row.receipts > 0 && row.candidateId;
}

function unique(rows) {
  const byId = new Map();
  for (const row of rows) {
    const prev = byId.get(row.candidateId);
    if (!prev || row.receipts > prev.receipts) byId.set(row.candidateId, row);
  }
  return [...byId.values()];
}

function fromApi(item) {
  return {
    candidateId: String(item.candidate_id ?? ""),
    name: String(item.name ?? ""),
    party: String(item.party ?? item.party_full ?? ""),
    state: String(item.state ?? ""),
    office: String(item.office ?? ""),
    district: item.district == null ? null : String(item.district),
    receipts: money(item.receipts) ?? 0,
    disbursements: money(item.disbursements) ?? 0,
    cash: money(item.last_cash_on_hand_end_period) ?? 0,
    through: day(item.coverage_end_date),
  };
}

function fromBulk(item) {
  return {
    candidateId: String(item.Cand_Id ?? ""),
    name: String(item.Cand_Name ?? ""),
    party: String(item.Cand_Party_Affiliation ?? ""),
    state: String(item.Cand_Office_St ?? ""),
    office: String(item.Cand_Office ?? ""),
    district: item.Cand_Office_Dist ? String(item.Cand_Office_Dist) : null,
    receipts: money(item.Total_Receipt) ?? 0,
    disbursements: money(item.Total_Disbursement) ?? 0,
    cash: money(item.Cash_On_Hand_COP) ?? 0,
    through: day(item.Coverage_End_Date),
  };
}

async function readJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "candate-voter" } });
  if (!response.ok) throw new Error(`OpenFEC returned HTTP ${response.status}`);
  return response.json();
}

async function loadApi(key) {
  const rows = [];
  for (const office of ["S", "H"]) {
    let page = 1;
    let pages = 1;
    do {
      const url = new URL(API);
      url.searchParams.set("api_key", key);
      url.searchParams.set("cycle", "2026");
      url.searchParams.set("office", office);
      url.searchParams.set("election_full", "false");
      url.searchParams.set("per_page", "100");
      url.searchParams.set("page", String(page));
      const body = await readJson(url);
      const results = Array.isArray(body.results) ? body.results : [];
      rows.push(...results.map(fromApi));
      pages = Number(body.pagination?.pages ?? 1);
      page += 1;
    } while (page <= pages);
  }
  return { rows, sourceUrl: `${API}?cycle=2026&office=H,S&election_full=false` };
}

async function loadBulk() {
  const response = await fetch(BULK, { headers: { "user-agent": "candate-voter" }, redirect: "follow" });
  if (!response.ok) throw new Error(`FEC bulk download returned HTTP ${response.status}`);
  const text = await response.text();
  return { rows: parseCsv(text).map(fromBulk), sourceUrl: BULK };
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

const key = process.env.FEC_API_KEY || "DEMO_KEY";
let loaded;
try {
  loaded = await loadApi(key);
} catch (error) {
  process.stderr.write(`OpenFEC API unavailable (${error instanceof Error ? error.message : "error"}). Using the official FEC 2026 candidate summary file.\n`);
  loaded = await loadBulk();
}

const kept = unique(loaded.rows.filter(keep));
if (kept.length === 0) throw new Error("No FEC campaign totals remained after filtering.");
const barr = kept.find((row) => row.candidateId === BARR) ?? loaded.rows.find((row) => row.candidateId === BARR);
if (!barr) throw new Error("Andy Barr totals are missing from the FEC source.");
if (barr.receipts !== BARR_STORED) {
  process.stderr.write(`Andy Barr receipts ${barr.receipts} differ from the stored ${BARR_STORED} because coverage runs through ${barr.through ?? "an unlisted date"} on the two-year period.\n`);
}

const today = new Date().toISOString().slice(0, 10);
const through = kept.map((row) => row.through).filter((day) => day && day <= today).sort().at(-1) ?? null;
const payload = {
  retrievedAt: new Date().toISOString(),
  sourceUrl: loaded.sourceUrl,
  through,
  sourceRows: kept.length,
  totals: {
    receipts: kept.reduce((sum, row) => sum + row.receipts, 0),
    disbursements: kept.reduce((sum, row) => sum + row.disbursements, 0),
    cash: kept.reduce((sum, row) => sum + row.cash, 0),
    campaigns: kept.length,
  },
  top: { senate: top(kept, "S"), house: top(kept, "H") },
  campaigns: kept.map((row) => ({ candidateId: row.candidateId, state: row.state, office: row.office, receipts: row.receipts })),
};

writeFileSync(OUT, `${JSON.stringify(payload)}\n`);
process.stdout.write(`Wrote ${kept.length} campaigns through ${through} from ${loaded.sourceUrl}\n`);
