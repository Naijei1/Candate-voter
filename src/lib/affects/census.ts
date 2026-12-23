import {
  FIPS_TO_POSTAL,
  HIT_TTL_MS,
  LOOKUP_BUDGET_MS,
  MAX_CACHE,
  MISS_TTL_MS,
  ZipLookupError,
  attr,
  featuresOf,
  isLookupTimeout,
  jsonHeaders,
  layerUrl,
  pointOf,
  readJson,
  stateOf,
  stateUrl,
  zctaUrl,
  type Feature,
} from "../geo";
import { AREA_KINDS, type AffectsPlace, type Area, type AreaKind } from "./types";

const LAYERS: Record<AreaKind, number> = { county: 82, city: 28, school: 14, stateSenate: 56, stateHouse: 58, congress: 54 };
const GEOCODER = "https://geocoding.geo.census.gov/geocoder/geographies/address";
type CacheEntry = { expires: number; place: AffectsPlace | null };
const zipCache = new Map<string, CacheEntry>();
export function clearAffectsZipCache() {
  zipCache.clear();
}

function emptyAreas(): Record<AreaKind, Area[]> {
  return { county: [], city: [], school: [], stateSenate: [], stateHouse: [], congress: [] };
}

function remember(zip: string, place: AffectsPlace | null, expires: number) {
  if (zipCache.size >= MAX_CACHE) {
    const oldest = zipCache.keys().next().value;
    if (oldest) zipCache.delete(oldest);
  }
  zipCache.set(zip, { expires, place });
}

function areaOf(feature: Feature): Area | null {
  const id = attr(feature, "GEOID");
  const name = attr(feature, "NAME");
  if (!id || !name) return null;
  const base = attr(feature, "BASENAME");
  const number = base && /^\d+$/.test(base) ? String(Number(base)) : undefined;
  return number ? { id, name, number } : { id, name };
}

function inState(feature: Feature, fips: string): boolean {
  const state = attr(feature, "STATE");
  if (!state) return true;
  return state.padStart(2, "0") === fips;
}

async function queryLayer(kind: AreaKind, geometry: unknown, fetchImpl: typeof fetch, signal: AbortSignal): Promise<Feature[]> {
  const body = new URLSearchParams({
    geometry: JSON.stringify(geometry),
    geometryType: "esriGeometryPolygon",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "NAME,BASENAME,GEOID,STATE",
    returnGeometry: "false",
    f: "json",
  });
  const response = await fetchImpl(layerUrl(LAYERS[kind]), {
    method: "POST",
    signal,
    cache: "no-store",
    headers: { ...jsonHeaders(), "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  return featuresOf(await readJson(response));
}

export async function censusZipPlaces(zip: string, fetchImpl: typeof fetch = fetch, now: number = Date.now(), budgetMs: number = LOOKUP_BUDGET_MS): Promise<AffectsPlace | null> {
  const cached = zipCache.get(zip);
  if (cached) {
    if (cached.expires > now) return cached.place ? structuredClone(cached.place) : null;
    zipCache.delete(zip);
  }
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ZipLookupError("Census district lookup timed out"));
    }, budgetMs);
  });
  const work = lookupZip(zip, fetchImpl, controller.signal, now);
  try {
    return await Promise.race([work, deadline]);
  } catch (error) {
    if (isLookupTimeout(error)) throw new ZipLookupError("Census district lookup timed out");
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
    void work.catch(() => {});
    void deadline.catch(() => {});
  }
}

async function lookupZip(zip: string, fetchImpl: typeof fetch, signal: AbortSignal, now: number): Promise<AffectsPlace | null> {
  const zcta = await readJson(await fetchImpl(zctaUrl(zip), { signal, headers: jsonHeaders(), cache: "no-store" }));
  const feature = featuresOf(zcta)[0];
  if (!feature) {
    remember(zip, null, now + MISS_TTL_MS);
    return null;
  }
  const geometry = feature.geometry;
  if (!geometry || typeof geometry !== "object") throw new ZipLookupError("Census ZCTA response did not include a boundary");
  const point = pointOf(feature);
  const headers = jsonHeaders();
  const statePromise = point ? fetchImpl(stateUrl(point), { signal, headers, cache: "no-store" }).then(readJson) : Promise.resolve(null);
  const layerPromises = AREA_KINDS.map((kind) => queryLayer(kind, geometry, fetchImpl, signal));
  const stateSettled = await Promise.allSettled([statePromise]);
  const layerSettled = await Promise.allSettled(layerPromises);
  const stateBody = stateSettled[0]?.status === "fulfilled" ? stateSettled[0].value : null;
  const state = stateOf(stateBody);
  if (!state || state === "conflict" || state === "unresolved") throw new ZipLookupError("Census district lookup could not resolve the state");
  const areas = emptyAreas();
  const missing: AreaKind[] = [];
  AREA_KINDS.forEach((kind, index) => {
    const result = layerSettled[index];
    if (!result || result.status !== "fulfilled") {
      missing.push(kind);
      return;
    }
    areas[kind] = result.value.filter((row) => inState(row, state.fips)).map(areaOf).filter((row): row is Area => Boolean(row));
  });
  const place: AffectsPlace = { zip, state: state.postal, precision: "zip", areas, missing };
  if (missing.length === 0) remember(zip, place, now + HIT_TTL_MS);
  return place;
}

const ADDRESS_LAYERS: Record<AreaKind, RegExp> = {
  county: /Counties$/,
  city: /Incorporated Places$/,
  school: /Unified School Districts$/,
  stateSenate: /State Legislative Districts - Upper$/,
  stateHouse: /State Legislative Districts - Lower$/,
  congress: /Congressional Districts$/,
};

function geoRows(geographies: Record<string, unknown>, suffix: RegExp): Area[] {
  const rows: Area[] = [];
  for (const [name, value] of Object.entries(geographies)) {
    if (!suffix.test(name) || !Array.isArray(value)) continue;
    for (const item of value) {
      if (!item || typeof item !== "object") continue;
      const feature = { attributes: item as Record<string, unknown> };
      const area = areaOf(feature);
      if (area) rows.push(area);
    }
  }
  return rows;
}

function layerPresent(geographies: Record<string, unknown>, suffix: RegExp): boolean {
  return Object.keys(geographies).some((name) => suffix.test(name));
}

function sameAreas(a: Area[], b: Area[]): boolean {
  const left = a.map((row) => row.id).sort().join(",");
  const right = b.map((row) => row.id).sort().join(",");
  return left === right;
}

export async function censusAddressPlaces(street: string, zip: string, fetchImpl: typeof fetch = fetch): Promise<
  | { ok: true; place: AffectsPlace }
  | { ok: false; reason: "not-found" | "ambiguous" | "unavailable" }
> {
  const trimmed = street.trim().slice(0, 120);
  if (!trimmed) return { ok: false, reason: "not-found" };
  const url = new URL(GEOCODER);
  url.searchParams.set("street", trimmed);
  url.searchParams.set("zip", zip);
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("vintage", "Current_Current");
  url.searchParams.set("layers", "all");
  url.searchParams.set("format", "json");
  try {
    const response = await fetchImpl(url, { cache: "no-store", headers: jsonHeaders(), signal: AbortSignal.timeout(LOOKUP_BUDGET_MS) });
    if (!response.ok) return { ok: false, reason: "unavailable" };
    const body = (await response.json()) as { result?: { addressMatches?: Array<{ geographies?: Record<string, unknown> }> } };
    const matches = body.result?.addressMatches ?? [];
    if (matches.length === 0) return { ok: false, reason: "not-found" };
    const parsed = matches.map((match) => {
      const geographies = match.geographies ?? {};
      const stateRows = geoRows(geographies, /States$/);
      const fips = stateRows[0]?.id?.padStart(2, "0") ?? "";
      const postal = FIPS_TO_POSTAL[fips] ?? "";
      const areas = emptyAreas();
      const missing: AreaKind[] = [];
      for (const kind of AREA_KINDS) {
        if (!layerPresent(geographies, ADDRESS_LAYERS[kind])) {
          missing.push(kind);
          continue;
        }
        areas[kind] = geoRows(geographies, ADDRESS_LAYERS[kind]);
        if (kind !== "city" && areas[kind].length === 0) missing.push(kind);
      }
      return { state: postal, areas, missing };
    });
    const first = parsed[0];
    if (!first?.state) return { ok: false, reason: "not-found" };
    if (parsed.some((row) => row.state !== first.state || AREA_KINDS.some((kind) => !sameAreas(row.areas[kind], first.areas[kind])) || row.missing.join() !== first.missing.join())) {
      return { ok: false, reason: "ambiguous" };
    }
    return { ok: true, place: { zip, state: first.state, precision: "address", areas: first.areas, missing: first.missing } };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
