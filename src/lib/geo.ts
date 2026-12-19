import { districtLabel, normalizeRegionId, type GeoRegion } from "./region";
import {
  stateName,
  canonicalDistrict,
  houseDistrictCodes,
  isPostalState,
  isSingleSeat,
  raceHasCandidates,
  type Race,
  stateConfig,
  type FullGuideCode
} from "./model";
import { default as kyDistricts } from "../../public/geo/cd120/KY.json";
import { default as kyCountyShapes } from "../../public/geo/counties/KY.json";
import { default as kyCounties } from "../../data/ky-counties.json";
import { readFileSync } from "node:fs";
import { default as path } from "node:path";
import { default as shapes } from "../data/us-states.json";
import { default as metadata } from "../data/fips.json";
export { US_POSTALS } from "./region";
export type Point = [number, number];

function ringArea(ring: Point[]): number {
  return ring.reduce((area, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return area + x * nextY - nextX * y;
  }, 0) / 2;
}

export function signedDistance([x, y]: Point, polygon: Point[][]): number {
  let inside = false;
  let distance = Infinity;
  for (const ring of polygon) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j];
      const [bx, by] = ring[i];
      if (ay > y !== by > y && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
      const dx = bx - ax;
      const dy = by - ay;
      const length = dx * dx + dy * dy;
      const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
      distance = Math.min(distance, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
    }
  }
  return (inside ? 1 : -1) * Math.sqrt(distance);
}

export function labelPoint(polygon: Point[][]): Point {
  const xs = polygon[0].map(([x]) => x);
  const ys = polygon[0].map(([, y]) => y);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs);
  const minY = Math.min(...ys),
    maxY = Math.max(...ys);
  let best = polygon[0][0];
  let clearance = 0;
  const tolerance = Math.min(0.5, Math.min(maxX - minX, maxY - minY) / 100);
  if (tolerance <= 0) return best;
  const cells = [{ x: (minX + maxX) / 2, y: (minY + maxY) / 2, half: Math.max(maxX - minX, maxY - minY) / 2 }];
  while (cells.length) {
    const { x, y, half } = cells.pop()!;
    const distance = signedDistance([x, y], polygon);
    if (distance > clearance) {
      best = [x, y];
      clearance = distance;
    }
    const upper = distance + half * Math.SQRT2;
    if (upper <= (clearance > 0 ? clearance + tolerance : 0) || half <= Number.EPSILON * Math.max(1, Math.abs(x), Math.abs(y))) continue;
    const step = half / 2;
    for (const dx of [-step, step]) {
      for (const dy of [-step, step]) cells.push({ x: x + dx, y: y + dy, half: step });
    }
  }
  return best;
}
export const CD119_SOURCE = "U.S. Census Bureau cartographic boundary cb_2024_us_cd119_5m";
export const CD119_VINTAGE = 2024;
export const CD119_CONGRESS = 119;
const HOUSE_ID = /^(\d{4})-house-([A-Z]{2})-(\d{2})$/;
type CdGeometry = { type: "Polygon"; coordinates: number[][][]; } | { type: "MultiPolygon"; coordinates: number[][][][]; };
type CdFeatureCollection = {
  type: "FeatureCollection";
  features: Array<{ type: "Feature"; properties: { district?: unknown; state?: unknown; }; geometry: CdGeometry; }>;
};
type ProjectedDistrict = {
  district: string;
  d: string;
  bboxW: number;
  bboxH: number;
  viewWidth: number;
  viewHeight: number;
  labelX: number;
  labelY: number;
};

export function raceForDistrict(races: readonly Race[], postal: string, district: string): Race | null {
  const code = normalizeRegionId("district", district, postal)?.slice(3);
  if (!code) return null;
  const matches = races.filter(race => {
    if (race.office !== "house" || race.state !== postal) return false;
    const id = HOUSE_ID.exec(race.raceId);
    return id?.[2] === postal && id[3] === code;
  });
  if (matches.length === 0) return null;
  return matches.find(race => raceHasCandidates(race)) ?? matches[0] ?? null;
}

export function districtHasCandidates(race: Race | null): boolean {
  return raceHasCandidates(race);
}

export function isCdFeatureCollection(value: unknown): value is CdFeatureCollection {
  if (!value || typeof value !== "object") return false;
  const row = value as { type?: unknown; features?: unknown; };
  return row.type === "FeatureCollection" && Array.isArray(row.features);
}

export function projectCollection(collection: CdFeatureCollection, width = 1000, height = 640, pad = 20, tight = false, localLatitude = false): ProjectedDistrict[] {
  const prepared: Array<{ district: string; polygons: number[][][][]; }> = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const feature of collection.features) {
    const raw = feature.properties?.district;
    if (typeof raw !== "string") continue;
    const district = raw.trim().padStart(2, "0");
    if (!/^\d{2}$/.test(district)) continue;
    const polygons = polygonsOf(feature.geometry);
    if (polygons.length === 0) continue;
    prepared.push({ district, polygons });
    for (const polygon of polygons) {
      for (const ring of polygon) {
        for (const pair of ring) {
          const x = pair[0];
          const y = pair[1];
          if (x == null || y == null) continue;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  if (!Number.isFinite(minX) || prepared.length === 0) return [];
  const longitudeScale = localLatitude ? Math.cos((minY + maxY) * Math.PI / 360) : 1;
  const spanX = (maxX - minX) * longitudeScale || 1;
  const spanY = maxY - minY || 1;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const scale = Math.min(innerW / spanX, innerH / spanY);
  const usedW = spanX * scale;
  const usedH = spanY * scale;
  const offsetX = pad + (innerW - usedW) / 2;
  const offsetY = pad + (innerH - usedH) / 2;
  return prepared.map(item => {
    const commands: string[] = [];
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    const projected = item.polygons.map(polygon => polygon.map(ring => {
      const points = ring.filter(pair => pair.length >= 2).map(([lon, lat]): Point => [Number(((tight ? pad : offsetX) + (lon - minX) * longitudeScale * scale).toFixed(1)), Number(((tight ? pad : offsetY) + (maxY - lat) * scale).toFixed(1))]);
      for (const [x, y] of points) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      if (points.length) commands.push(`M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`);
      return points;
    }));
    const area = (polygon: Point[][]) => polygon.reduce((sum, ring, i) => sum + (i ? -1 : 1) * Math.abs(ringArea(ring)), 0);
    const largest = projected.filter(polygon => polygon[0]?.length).sort((a, b) => area(b) - area(a))[0];
    const [labelX, labelY] = largest ? labelPoint(largest) : [pad, pad];
    return {
      district: item.district,
      d: commands.join(""),
      labelX,
      labelY,
      bboxW: right - left,
      bboxH: bottom - top,
      viewWidth: tight ? usedW + pad * 2 : width,
      viewHeight: tight ? usedH + pad * 2 : height
    };
  });
}

function polygonsOf(geometry: CdGeometry | undefined): number[][][][] {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

export function congressionalDistricts(body: unknown): string[] {
  const matches = (body as { result?: { addressMatches?: unknown[]; }; })?.result?.addressMatches;
  if (!Array.isArray(matches)) return [];
  const found: string[] = [];
  for (const match of matches) {
    const layers = (match as { geographies?: Record<string, unknown>; })?.geographies ?? {};
    for (const [name, rows] of Object.entries(layers)) {
      if (!/congressional district/i.test(name) || !Array.isArray(rows)) continue;
      for (const row of rows) {
        const record = row as { CD120?: unknown; BASENAME?: unknown; };
        const code = typeof record.CD120 === "string" ? record.CD120 : null;
        const basename = typeof record.BASENAME === "string" ? record.BASENAME.padStart(2, "0") : null;
        const text = code && /^\d{2}$/.test(code) ? code : basename && /^\d{2}$/.test(basename) ? basename : "";
        if (text) found.push(text);
      }
    }
  }
  return found;
}
export const DC_CALLOUT = { x1: 825.8, y1: 261.2, x2: 996, y2: 506, labelX: 1004, labelY: 506 } as const;
export const CALLOUT_POSTALS = new Set(["VT", "NH", "MA", "RI", "CT", "NJ", "DE", "DC"]);
type CountyMapState = FullGuideCode;
type CountyShape = {
  fips: string;
  name: string;
  d: string;
  x: number;
  y: number;
  radius: number;
  districts: number[];
  clerk: string | null;
  clerkUrl: string | null;
};
type DistrictShape = { code: string; number: number; d: string; labelX: number; labelY: number; };
type StateMap = {
  viewBox: string;
  counties: CountyShape[];
  districtViewBox: string;
  districts: DistrictShape[];
  districtSource: string | null;
  clerkSource: string | null;
};
type CountyFile = { viewBox: string; counties: Array<{ fips: string; d: string; x: number; y: number; radius: number; }>; };
type CountyRow = {
  fips: string;
  name: string;
  districts: string[];
  districtSource?: string;
  clerk?: string;
  clerkUrl?: string;
  clerkSource?: string;
};
const SOURCES: Record<CountyMapState, { shapes: CountyFile; rows: CountyRow[]; districts: CdFeatureCollection; }> = {
  KY: { shapes: kyCountyShapes as CountyFile, rows: kyCounties as CountyRow[], districts: kyDistricts as unknown as CdFeatureCollection }
};
const cache = new Map<CountyMapState, StateMap>();

export function stateMap(code: CountyMapState = stateConfig().code): StateMap {
  const hit = cache.get(code);
  if (hit) return hit;
  const source = SOURCES[code];
  const hints = stateConfig(code).mapHints;
  const rows = new Map(source.rows.map(row => [row.fips, row]));
  const counties = source.shapes.counties.map(shape => {
    const row = rows.get(shape.fips);
    return {
      ...shape,
      name: row?.name ?? shape.fips,
      districts: (row?.districts ?? []).map(Number).sort((a, b) => a - b),
      clerk: row?.clerk ?? null,
      clerkUrl: row?.clerkUrl ?? null
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const projected = projectCollection(source.districts, 1000, 640, hints.fitPad, true, hints.localLatitude);
  const width = projected[0]?.viewWidth ?? 1000;
  const height = projected[0]?.viewHeight ?? 640;
  const map: StateMap = {
    viewBox: source.shapes.viewBox,
    counties,
    districtViewBox: `0 0 ${Math.round(width * 10) / 10} ${Math.round(height * 10) / 10}`,
    districts: projected.map(row => ({
      code: row.district,
      number: Number(row.district),
      d: row.d,
      labelX: Math.round(row.labelX * 10) / 10,
      labelY: Math.round(row.labelY * 10) / 10
    })).sort((a, b) => a.number - b.number),
    districtSource: source.rows[0]?.districtSource ?? null,
    clerkSource: source.rows.find(row => row.clerkSource)?.clerkSource ?? null
  };
  cache.set(code, map);
  return map;
}

export function countyNamed(name: string, code: CountyMapState = stateConfig().code): CountyShape | null {
  const want = name.trim().toLowerCase().replace(/\s+county$/, "");
  return stateMap(code).counties.find(county => county.name.toLowerCase() === want) ?? null;
}
type OutlineMap = { viewBox: string; districts: ProjectedDistrict[]; count: number; };

export function outlineMap(postal: string): OutlineMap {
  const count = houseDistrictCodes(postal).length;
  try {
    const raw = JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", "cd119", `${postal}.json`), "utf8")) as unknown;
    if (!isCdFeatureCollection(raw)) return { viewBox: "0 0 1000 640", districts: [], count };
    const districts = projectCollection(raw, 1000, 1200, 8, true, true);
    const first = districts[0];
    const viewBox = first ? `0 0 ${first.viewWidth.toFixed(1)} ${first.viewHeight.toFixed(1)}` : "0 0 1000 640";
    return {
      viewBox,
      districts: districts.sort((a, b) => a.district.localeCompare(b.district)),
      count
    };
  } catch {
    return { viewBox: "0 0 1000 640", districts: [], count };
  }
}
export const US_MAP_VIEW = { width: 960, height: 600 } as const;
export type UsStateShape = { postal: string; x: number; y: number; d: string; };
export const US_STATE_SHAPES: readonly UsStateShape[] = shapes;
const TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer";
const ZCTA_LAYER = 2;
const CD_LAYER = 54;
const STATE_LAYER = 80;
const LOOKUP_BUDGET_MS = 7_000;
const HIT_TTL_MS = 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE = 5_000;
const FIPS_TO_POSTAL: Record<string, string> = metadata;
export type ZipDistrictHit = { state: string; districts: string[]; };
export class ZipLookupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZipLookupError";
  }
}
type CacheEntry = { expires: number; hit: ZipDistrictHit | null; };
const zipCache = new Map<string, CacheEntry>();

export function clearZipDistrictCache(): void {
  zipCache.clear();
}
type Feature = { attributes?: Record<string, unknown>; geometry?: unknown; };
type StateHit = { postal: string; fips: string; };
type CdHit = { fips: string; district: string; };

export async function censusZipDistricts(zip: string, fetchImpl: typeof fetch = fetch, now: number = Date.now(), budgetMs: number = LOOKUP_BUDGET_MS): Promise<ZipDistrictHit | null> {
  const cached = zipCache.get(zip);
  if (cached) {
    if (cached.expires > now) return cached.hit;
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
  const work = lookupDistricts(zip, fetchImpl, controller.signal, now);
  try {
    return await Promise.race([work, deadline]);
  } catch (error) {
    if (isLookupTimeout(error)) {
      throw new ZipLookupError("Census district lookup timed out");
    }
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
    void work.catch(() => {});
    void deadline.catch(() => {});
  }
}

async function lookupDistricts(zip: string, fetchImpl: typeof fetch, signal: AbortSignal, now: number): Promise<ZipDistrictHit | null> {
  const zcta = await readJson(await fetchImpl(zctaUrl(zip), { signal, headers: jsonHeaders(), cache: "no-store" }));
  const feature = featuresOf(zcta)[0];
  if (!feature) {
    remember(zip, null, now + MISS_TTL_MS);
    return null;
  }
  const geometry = feature.geometry;
  if (!geometry || typeof geometry !== "object") {
    throw new ZipLookupError("Census ZCTA response did not include a boundary");
  }
  const point = pointOf(feature);
  const headers = jsonHeaders();
  const statePromise = point ? fetchImpl(stateUrl(point), { signal, headers, cache: "no-store" }).then(readJson) : Promise.resolve(null);
  const cdPromise = fetchImpl(layerUrl(CD_LAYER), {
    method: "POST",
    signal,
    cache: "no-store",
    headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      geometry: JSON.stringify(geometry),
      geometryType: "esriGeometryPolygon",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
      outFields: "STATE,CD120,GEOID",
      returnGeometry: "false",
      f: "json"
    })
  }).then(readJson);
  const [stateBody, cdBody] = await Promise.all([statePromise, cdPromise]);
  const hit = resolveDistricts(stateOf(stateBody), cdsOf(cdBody));
  remember(zip, hit, now + (hit ? HIT_TTL_MS : MISS_TTL_MS));
  return hit;
}

function isLookupTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "AbortError" || error.name === "TimeoutError" || error.message === "Census district lookup timed out";
}

export function resolveDistricts(state: StateHit | "conflict" | "unresolved" | null, cds: readonly CdHit[]): ZipDistrictHit | null {
  if (state === "conflict" || state === "unresolved") return null;
  if (state) {
    return hitFor(state.postal, cds.filter(cd => cd.fips === state.fips));
  }
  const byPostal = new Map<string, CdHit[]>();
  for (const cd of cds) {
    const postal = FIPS_TO_POSTAL[cd.fips];
    if (!postal) continue;
    const group = byPostal.get(postal);
    if (group) group.push(cd);else byPostal.set(postal, [cd]);
  }
  if (byPostal.size !== 1) return null;
  const [postal, group] = [...byPostal.entries()][0] ?? [];
  if (!postal || !group) return null;
  return hitFor(postal, group);
}

function hitFor(postal: string, cds: readonly CdHit[]): ZipDistrictHit | null {
  if (!isPostalState(postal)) return null;
  const districts = new Set<string>();
  for (const cd of cds) {
    const district = houseDistrict(postal, cd.district);
    if (district) districts.add(district);
  }
  if (districts.size === 0) return null;
  return { state: postal, districts: [...districts].sort() };
}

function houseDistrict(state: string, raw: string): string | null {
  const digits = raw.trim();
  if (!/^\d{1,2}$/.test(digits)) return null;
  const padded = digits.padStart(2, "0");
  if (isSingleSeat(state)) return canonicalDistrict(state, padded);
  return normalizeRegionId("district", padded, state)?.slice(3) ?? null;
}

function stateOf(body: unknown): StateHit | "conflict" | "unresolved" | null {
  if (body == null) return null;
  const found = new Map<string, StateHit>();
  for (const feature of featuresOf(body)) {
    const postal = attr(feature, "STUSAB")?.toUpperCase() ?? null;
    const fips = fipsOf(attr(feature, "STATE"));
    if (!postal || !fips || !isPostalState(postal)) continue;
    if (FIPS_TO_POSTAL[fips] !== postal) return "conflict";
    found.set(fips, { postal, fips });
  }
  if (found.size === 0) return "unresolved";
  if (found.size > 1) return "conflict";
  return [...found.values()][0] ?? null;
}

function cdsOf(body: unknown): CdHit[] {
  const cds: CdHit[] = [];
  for (const feature of featuresOf(body)) {
    const fips = fipsOf(attr(feature, "STATE"));
    const district = attr(feature, "CD120") ?? geoidDistrict(attr(feature, "GEOID"));
    if (!fips || !district) continue;
    cds.push({ fips, district });
  }
  return cds;
}

function geoidDistrict(geoid: string | null): string | null {
  if (!geoid || geoid.length < 2) return null;
  return geoid.slice(-2);
}

function fipsOf(value: string | null): string | null {
  if (!value || !/^\d{1,2}$/.test(value)) return null;
  return value.padStart(2, "0");
}

function pointOf(feature: Feature): { lat: number; lon: number; } | null {
  const lat = Number(attr(feature, "INTPTLAT"));
  const lon = Number(attr(feature, "INTPTLON"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

function featuresOf(body: unknown): Feature[] {
  if (!body || typeof body !== "object") return [];
  const features = (body as { features?: unknown; }).features;
  if (!Array.isArray(features)) return [];
  return features.filter((item): item is Feature => Boolean(item) && typeof item === "object");
}

function attr(feature: Feature, name: string): string | null {
  const value = feature.attributes?.[name];
  if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) {
    throw new ZipLookupError(`Census district lookup returned HTTP ${response.status}`);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ZipLookupError("Census district lookup returned invalid JSON");
  }
  if (body && typeof body === "object" && "error" in body) {
    throw new ZipLookupError("Census district lookup rejected the query");
  }
  return body;
}

function zctaUrl(zip: string): string {
  return layerUrl(ZCTA_LAYER, {
    where: `ZCTA5='${zip}'`,
    outFields: "ZCTA5,INTPTLAT,INTPTLON",
    returnGeometry: "true",
    outSR: "4326",
    geometryPrecision: "4",
    f: "json"
  });
}

function stateUrl(point: { lat: number; lon: number; }): string {
  return layerUrl(STATE_LAYER, {
    geometry: JSON.stringify({ x: point.lon, y: point.lat }),
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "STATE,STUSAB",
    returnGeometry: "false",
    f: "json"
  });
}

function layerUrl(layer: number, params: Record<string, string> = {}): string {
  const url = new URL(`${TIGER}/${layer}/query`);
  url.search = new URLSearchParams(params).toString();
  return url.toString();
}

function jsonHeaders(): HeadersInit {
  return { accept: "application/json", "user-agent": "candate-voter" };
}

function remember(zip: string, hit: ZipDistrictHit | null, expires: number): void {
  if (zipCache.size >= MAX_CACHE) {
    const oldest = zipCache.keys().next().value;
    if (oldest) zipCache.delete(oldest);
  }
  zipCache.set(zip, { expires, hit });
}
type RegionMap = { viewBox: string; regions: GeoRegion[]; };

export function stateRegions(): RegionMap {
  const regions = US_STATE_SHAPES.flatMap(({ postal, d, x, y }) => {
    const id = normalizeRegionId("state", postal);
    if (!id) return [];
    if (id === "DC") return [];
    const href = "/states/" + id.toLowerCase();
    const hit = /^(MA|MD|NH|NJ|VT|CT|DE|RI)$/.test(id) ? 12 : undefined;
    return [{ id, d, x, y, label: stateName(id), short: id, hit, href, featured: id === stateConfig().code }];
  });
  return { viewBox: "0 0 960 600", regions };
}

export function districtRegions(postal: string): RegionMap {
  const state = normalizeRegionId("state", postal);
  if (!state) return { viewBox: "0 0 1000 640", regions: [] };
  const guide = state === stateConfig().code ? stateMap() : null;
  const map = guide ? { viewBox: guide.districtViewBox, districts: guide.districts } : outlineMap(state);
  const regions = map.districts.flatMap(row => {
    const code = "code" in row ? row.code : row.district;
    const id = normalizeRegionId("district", code, state);
    if (!id) return [];
    const short = code === "00" ? "AL" : String(Number(code));
    return [{ id, short, label: districtLabel(id), d: row.d, x: row.labelX, y: row.labelY }];
  });
  return { viewBox: map.viewBox, regions };
}

export function countyRegions(postal: string): RegionMap {
  if (normalizeRegionId("state", postal) !== stateConfig().code) return { viewBox: "0 0 1000 640", regions: [] };
  const { viewBox, counties } = stateMap();
  const regions = counties.flatMap(({ fips, d, x, y, radius, name }) => {
    const id = normalizeRegionId("county", fips, postal);
    return id ? [{ id, d, x, y, hit: radius, label: name }] : [];
  });
  return { viewBox, regions };
}
