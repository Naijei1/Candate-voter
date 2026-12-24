import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { retryWiki } from "./http.mjs";
import { writeJson } from "./store.mjs";

const FAILED_MS = 30 * 24 * 60 * 60 * 1000;

function qid(value) {
  const text = String(value ?? "");
  const match = /Q[1-9]\d*/.exec(text);
  return match ? match[0] : null;
}

function claimValues(entity, prop) {
  return (entity.claims?.[prop] ?? []).flatMap((claim) => {
    const value = claim.mainsnak?.datavalue?.value;
    return value == null ? [] : [value];
  });
}

function itemIds(entity, prop) {
  return claimValues(entity, prop).flatMap((value) => (value.id ? [value.id] : value["numeric-id"] ? [`Q${value["numeric-id"]}`] : []));
}

function strings(entity, prop) {
  return claimValues(entity, prop).flatMap((value) => (typeof value === "string" ? [value] : []));
}

function timeValue(entity, prop) {
  const value = claimValues(entity, prop)[0];
  return value?.time ?? null;
}

function commonsImage(entity) {
  const value = claimValues(entity, "P18")[0];
  return typeof value === "string" ? value : null;
}

function jurisdictionIds(entity) {
  const ids = [];
  for (const claim of entity.claims?.P39 ?? []) {
    for (const qual of claim.qualifiers?.P1001 ?? []) {
      const id = qual.datavalue?.value?.id;
      if (id) ids.push(id);
    }
  }
  return ids;
}

export function normalizeEntity(id, raw) {
  if (!raw || raw.missing) return null;
  const labels = raw.labels ?? {};
  const aliases = (raw.aliases?.en ?? []).map((row) => row.value);
  const occupations = itemIds(raw, "P106");
  return {
    id,
    label: labels.en?.value ?? "",
    aliases,
    description: raw.descriptions?.en?.value ?? "",
    fullName: strings(raw, "P1477")[0] ?? strings(raw, "P1559")[0] ?? "",
    human: itemIds(raw, "P31").includes("Q5"),
    dead: Boolean(timeValue(raw, "P570")),
    birth: timeValue(raw, "P569"),
    image: commonsImage(raw),
    fecIds: strings(raw, "P1839"),
    bioguide: strings(raw, "P1157")[0] ?? null,
    politician: occupations.includes("Q82955"),
    occupations,
    positions: itemIds(raw, "P39"),
    candidacies: itemIds(raw, "P3602"),
    jurisdictions: jurisdictionIds(raw),
    positionLabels: [],
    candidacyLabels: [],
  };
}

function failedPath(root) {
  return join(root, ".cache", "photo-sync", "failed-name-searches.json");
}

function readFailed(root) {
  const path = failedPath(root);
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, "utf8"));
}

export function rememberFailedSearch(root, key, now = Date.now()) {
  const failed = readFailed(root);
  failed[key] = now;
  writeJson(failedPath(root), failed);
}

export function failedSearchFresh(root, key, now = Date.now()) {
  const at = readFailed(root)[key];
  return Boolean(at && now - at < FAILED_MS);
}

export async function sparql(http, query) {
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`;
  return retryWiki(() => http.json(url));
}

export async function fecIdMatches(http, fecIds) {
  const found = new Map();
  for (let i = 0; i < fecIds.length; i += 40) {
    const batch = fecIds.slice(i, i + 40);
    const values = batch.map((id) => `"${id}"`).join(" ");
    const query = `SELECT ?item ?fec ?image ?bio WHERE { VALUES ?fec { ${values} } ?item wdt:P1839 ?fec . OPTIONAL { ?item wdt:P18 ?image } OPTIONAL { ?item wdt:P1157 ?bio } }`;
    const data = await sparql(http, query);
    for (const row of data.results?.bindings ?? []) {
      const fec = row.fec?.value;
      const id = qid(row.item?.value);
      if (!fec || !id) continue;
      const list = found.get(fec) ?? [];
      list.push({ id, image: row.image?.value ?? null, bioguide: row.bio?.value ?? null });
      found.set(fec, list);
    }
  }
  return found;
}

export async function stateIds(http) {
  const query = `SELECT ?state ?iso WHERE { ?state wdt:P31 wd:Q35657 . ?state wdt:P300 ?iso . }`;
  const data = await sparql(http, query);
  const map = {};
  for (const row of data.results?.bindings ?? []) {
    const iso = /^US-([A-Z]{2})$/.exec(row.iso?.value ?? "");
    const id = qid(row.state?.value);
    if (iso && id) map[iso[1]] = id;
  }
  return map;
}

export async function searchEntities(http, text) {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(text)}&language=en&uselang=en&type=item&limit=8&format=json&maxlag=5`;
  const data = await retryWiki(() => http.json(url));
  return (data.search ?? []).map((row) => ({
    id: row.id,
    label: row.label ?? "",
    description: row.description ?? "",
    matchType: row.match?.type ?? "label",
    matchText: row.match?.text ?? "",
  }));
}

export async function getEntities(http, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  const out = {};
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50);
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch.join("|")}&props=labels|aliases|descriptions|claims&languages=en&format=json&maxlag=5`;
    const data = await retryWiki(() => http.json(url));
    for (const id of batch) out[id] = normalizeEntity(id, data.entities?.[id]);
  }
  return out;
}

export async function fillRoleLabels(http, entities) {
  const ids = [...new Set(entities.flatMap((entity) => [...(entity.positions ?? []), ...(entity.candidacies ?? [])]))];
  if (!ids.length) return entities;
  const labels = await getEntities(http, ids);
  for (const entity of entities) {
    entity.positionLabels = (entity.positions ?? []).map((id) => labels[id]?.label).filter(Boolean);
    entity.candidacyLabels = (entity.candidacies ?? []).map((id) => labels[id]?.label).filter(Boolean);
    entity.jurisdictions = [...new Set([...(entity.jurisdictions ?? []), ...((entity.positions ?? []).flatMap((id) => labels[id]?.jurisdictions ?? []))])];
  }
  return entities;
}

export function searchQueries(fecName, displayName) {
  const queries = [displayName];
  if (fecName && fecName !== displayName) queries.push(fecName.replace(",", " "));
  return [...new Set(queries.filter(Boolean))];
}
