import { readFileSync } from "node:fs";
import { join } from "node:path";
import { campaignPeople, extraFilers, readCachedFecPeople } from "./fec.mjs";

const CURRENT = "https://unitedstates.github.io/congress-legislators/legislators-current.json";
const HISTORICAL = "https://unitedstates.github.io/congress-legislators/legislators-historical.json";

function load(root, file) {
  return JSON.parse(readFileSync(join(root, "data", file), "utf8"));
}

function fecIds(row) {
  const ids = row.id?.fec ?? row.fecIds ?? [];
  return [...new Set(ids.filter(Boolean))].sort();
}

function bioguideOf(row) {
  return row.id?.bioguide ?? row.bioguide ?? null;
}

function displayName(row) {
  return row.name?.official_full ?? row.name?.official ?? [row.name?.first, row.name?.last].filter(Boolean).join(" ") ?? row.name;
}

function lastState(row) {
  const term = (row.terms ?? []).at(-1);
  return term?.state ?? row.state ?? null;
}

export function loadLocalPeople(root) {
  const members = load(root, "us-congressional-officeholders.json").members;
  const governors = load(root, "us-governors.json").governors;
  const fecRows = readCachedFecPeople(root)?.rows ?? [];
  const campaigns = campaignPeople(root, fecRows);
  const incoming = load(root, "incoming-congress-120.json").seats;
  return {
    members: members.map((row) => ({ name: row.name, bioguide: row.bioguide, state: row.state, fecIds: [...row.fecIds].sort(), office: row.office })),
    former: [],
    governors,
    campaigns,
    extras: extraFilers(fecRows, new Set(campaigns.map((row) => row.candidateId))),
    incoming,
  };
}

export async function loadPeople(root, http) {
  const members = load(root, "us-congressional-officeholders.json").members;
  const governors = load(root, "us-governors.json").governors;
  const campaigns = load(root, "us-fec-totals.json").campaigns;
  const current = await http.json(CURRENT);
  const historical = await http.json(HISTORICAL);
  const currentIds = new Set(members.map((row) => row.bioguide));
  const campaignIds = new Set(campaigns.map((row) => row.candidateId));
  const byFec = new Map();
  for (const row of [...historical, ...current]) {
    for (const fec of fecIds(row)) byFec.set(fec, row);
  }
  const former = [];
  const seen = new Set();
  for (const campaign of campaigns) {
    const row = byFec.get(campaign.candidateId);
    const bioguide = row ? bioguideOf(row) : null;
    if (!bioguide || currentIds.has(bioguide) || seen.has(bioguide)) continue;
    if (!fecIds(row).some((id) => campaignIds.has(id))) continue;
    seen.add(bioguide);
    former.push({
      name: displayName(row),
      bioguide,
      state: lastState(row) ?? campaign.state,
      fecIds: fecIds(row),
      office: campaign.office === "S" ? "senate" : "house",
    });
  }
  const incoming = load(root, "incoming-congress-120.json").seats;
  return {
    members: members.map((row) => ({ name: row.name, bioguide: row.bioguide, state: row.state, fecIds: [...row.fecIds].sort(), office: row.office })),
    former: former.sort((a, b) => a.bioguide.localeCompare(b.bioguide)),
    governors,
    incoming,
  };
}
