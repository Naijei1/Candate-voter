import { houseDistrictCodes, raceHasCandidates } from "../data/model";
import { type Race } from "../types";
import { default as kyDistricts } from "../../../public/geo/cd120/KY.json";
import { default as kyCountyShapes } from "../../../public/geo/counties/KY.json";
import { default as kyCounties } from "../../../data/ky-counties.json";
import { stateConfig, type FullGuideCode } from "@/lib/states";
import { readFileSync } from "node:fs";
import { default as path } from "node:path";
import { default as shapes } from "../../data/us-states.json";
export type Point = [number, number];
function ringArea(ring: Point[]): number { return ring.reduce((area, [x, y], i) => { const [nextX, nextY] = ring[(i + 1) % ring.length]; return area + x * nextY - nextX * y; }, 0) / 2; }

export function signedDistance([x, y]: Point, polygon: Point[][]): number { let inside = false; let distance = Infinity; for (const ring of polygon) { for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j]; const [bx, by] = ring[i]; if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside; const dx = bx - ax; const dy = by - ay; const length = dx * dx + dy * dy;
      const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0; distance = Math.min(distance, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2); } }
  return (inside ? 1 : -1) * Math.sqrt(distance); }

export function labelPoint(polygon: Point[][]): Point { const xs = polygon[0].map(([x]) => x); const ys = polygon[0].map(([, y]) => y); const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys); let best = polygon[0][0]; let clearance = 0; const tolerance = Math.min(0.5, Math.min(maxX - minX, maxY - minY) / 100); if (tolerance <= 0) return best;
  const cells = [{ x: (minX + maxX) / 2, y: (minY + maxY) / 2, half: Math.max(maxX - minX, maxY - minY) / 2 }]; while (cells.length) { const { x, y, half } = cells.pop()!; const distance = signedDistance([x, y], polygon);
    if (distance > clearance) { best = [x, y]; clearance = distance; } const upper = distance + half * Math.SQRT2;
    if (upper <= (clearance > 0 ? clearance + tolerance : 0) || half <= Number.EPSILON * Math.max(1, Math.abs(x), Math.abs(y))) continue; const step = half / 2;
    for (const dx of [-step, step]) { for (const dy of [-step, step]) cells.push({ x: x + dx, y: y + dy, half: step }); } } return best; }
export const CD119_SOURCE = "U.S. Census Bureau cartographic boundary cb_2024_us_cd119_5m"; export const CD119_VINTAGE = 2024; export const CD119_CONGRESS = 119; const HOUSE_ID = /^(\d{4})-house-([A-Z]{2})-(\d{2})$/;
type CdGeometry = { type: "Polygon"; coordinates: number[][][] } | { type: "MultiPolygon"; coordinates: number[][][][] };
type CdFeatureCollection = { type: "FeatureCollection"; features: Array<{ type: "Feature"; properties: { district?: unknown; state?: unknown }; geometry: CdGeometry; }>; };
type ProjectedDistrict = { district: string; d: string; bboxW: number; bboxH: number; viewWidth: number; viewHeight: number; labelX: number; labelY: number; };

export function districtCodeForMap(postal: string, district: string): string | null { const code = district.trim().padStart(2, "0"); if (!/^\d{2}$/.test(code)) return null; if (!houseDistrictCodes(postal).includes(code)) return null;
  return code; }

export function raceForDistrict(races: readonly Race[], postal: string, district: string): Race | null { const code = districtCodeForMap(postal, district); if (!code) return null;
  const matches = races.filter((race) => { if (race.office !== "house" || race.state !== postal) return false; const id = HOUSE_ID.exec(race.raceId); return id?.[2] === postal && id[3] === code; });
  if (matches.length === 0) return null; return matches.find((race) => raceHasCandidates(race)) ?? matches[0] ?? null; }
export function districtHasCandidates(race: Race | null): boolean { return raceHasCandidates(race); }

export function isCdFeatureCollection(value: unknown): value is CdFeatureCollection { if (!value || typeof value !== "object") return false; const row = value as { type?: unknown; features?: unknown };
  return row.type === "FeatureCollection" && Array.isArray(row.features); }

export function projectCollection(collection: CdFeatureCollection, width = 1000, height = 640, pad = 20, tight = false, localLatitude = false): ProjectedDistrict[] {
  const prepared: Array<{ district: string; polygons: number[][][][] }> = []; let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity; for (const feature of collection.features) {
    const raw = feature.properties?.district; if (typeof raw !== "string") continue; const district = raw.trim().padStart(2, "0"); if (!/^\d{2}$/.test(district)) continue; const polygons = polygonsOf(feature.geometry);
    if (polygons.length === 0) continue; prepared.push({ district, polygons }); for (const polygon of polygons) {
      for (const ring of polygon) { for (const pair of ring) { const x = pair[0]; const y = pair[1]; if (x == null || y == null) continue; if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; } } } }
  if (!Number.isFinite(minX) || prepared.length === 0) return []; const longitudeScale = localLatitude ? Math.cos((minY + maxY) * Math.PI / 360) : 1; const spanX = (maxX - minX) * longitudeScale || 1;
  const spanY = maxY - minY || 1; const innerW = width - pad * 2; const innerH = height - pad * 2; const scale = Math.min(innerW / spanX, innerH / spanY); const usedW = spanX * scale; const usedH = spanY * scale;
  const offsetX = pad + (innerW - usedW) / 2; const offsetY = pad + (innerH - usedH) / 2; return prepared.map((item) => { const commands: string[] = [];
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity; const projected = item.polygons.map((polygon) => polygon.map((ring) => {
      const points = ring.filter((pair) => pair.length >= 2).map(([lon, lat]): Point => [ Number(((tight ? pad : offsetX) + (lon - minX) * longitudeScale * scale).toFixed(1)), Number(((tight ? pad : offsetY) + (maxY - lat) * scale).toFixed(1)),
      ]); for (const [x, y] of points) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
      if (points.length) commands.push(`M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`); return points; }));
    const area = (polygon: Point[][]) => polygon.reduce((sum, ring, i) => sum + (i ? -1 : 1) * Math.abs(ringArea(ring)), 0);
    const largest = projected.filter((polygon) => polygon[0]?.length).sort((a, b) => area(b) - area(a))[0]; const [labelX, labelY] = largest ? labelPoint(largest) : [pad, pad];
    return { district: item.district, d: commands.join(""), labelX, labelY, bboxW: right - left, bboxH: bottom - top, viewWidth: tight ? usedW + pad * 2 : width, viewHeight: tight ? usedH + pad * 2 : height }; }); }
function polygonsOf(geometry: CdGeometry | undefined): number[][][][] { if (!geometry) return []; if (geometry.type === "Polygon") return [geometry.coordinates]; if (geometry.type === "MultiPolygon") return geometry.coordinates; return []; }

export function congressionalDistricts(body: unknown): string[] { const matches = (body as { result?: { addressMatches?: unknown[] } })?.result?.addressMatches; if (!Array.isArray(matches)) return [];
  const found: string[] = []; for (const match of matches) { const layers = (match as { geographies?: Record<string, unknown> })?.geographies ?? {}; for (const [name, rows] of Object.entries(layers)) {
      if (!/congressional district/i.test(name) || !Array.isArray(rows)) continue; for (const row of rows) { const record = row as { CD120?: unknown; BASENAME?: unknown };
        const code = typeof record.CD120 === "string" ? record.CD120 : null; const basename = typeof record.BASENAME === "string" ? record.BASENAME.padStart(2, "0") : null;
        const text = code && /^\d{2}$/.test(code) ? code : basename && /^\d{2}$/.test(basename) ? basename : ""; if (text) found.push(text); } } } return found; }
export const DC_CALLOUT = { x1: 825.8, y1: 261.2, x2: 996, y2: 506, labelX: 1004, labelY: 506 } as const; export const CALLOUT_POSTALS = new Set(["VT", "NH", "MA", "RI", "CT", "NJ", "DE", "DC"]);
type CountyMapState = FullGuideCode; type CountyShape = { fips: string; name: string; d: string; x: number; y: number; radius: number; districts: number[]; clerk: string | null; clerkUrl: string | null; };
type DistrictShape = { code: string; number: number; d: string; labelX: number; labelY: number };
type StateMap = { viewBox: string; counties: CountyShape[]; districtViewBox: string; districts: DistrictShape[]; districtSource: string | null; clerkSource: string | null; };
type CountyFile = { viewBox: string; counties: Array<{ fips: string; d: string; x: number; y: number; radius: number }> };
type CountyRow = { fips: string; name: string; districts: string[]; districtSource?: string; clerk?: string; clerkUrl?: string; clerkSource?: string };

const SOURCES: Record<CountyMapState, { shapes: CountyFile; rows: CountyRow[]; districts: CdFeatureCollection }> = {
  KY: { shapes: kyCountyShapes as CountyFile, rows: kyCounties as CountyRow[], districts: kyDistricts as unknown as CdFeatureCollection } };
const cache = new Map<CountyMapState, StateMap>();

export function stateMap(code: CountyMapState = stateConfig().code): StateMap { const hit = cache.get(code); if (hit) return hit; const source = SOURCES[code]; const hints = stateConfig(code).mapHints;
  const rows = new Map(source.rows.map((row) => [row.fips, row])); const counties = source.shapes.counties .map((shape) => { const row = rows.get(shape.fips);
      return { ...shape, name: row?.name ?? shape.fips, districts: (row?.districts ?? []).map(Number).sort((a, b) => a - b), clerk: row?.clerk ?? null, clerkUrl: row?.clerkUrl ?? null };
    }).sort((a, b) => a.name.localeCompare(b.name)); const projected = projectCollection(source.districts, 1000, 640, hints.fitPad, true, hints.localLatitude); const width = projected[0]?.viewWidth ?? 1000;
  const height = projected[0]?.viewHeight ?? 640;
  const map: StateMap = { viewBox: source.shapes.viewBox, counties, districtViewBox: `0 0 ${Math.round(width * 10) / 10} ${Math.round(height * 10) / 10}`, districts: projected
      .map((row) => ({ code: row.district, number: Number(row.district), d: row.d, labelX: Math.round(row.labelX * 10) / 10, labelY: Math.round(row.labelY * 10) / 10 })).sort((a, b) => a.number - b.number),
    districtSource: source.rows[0]?.districtSource ?? null, clerkSource: source.rows.find((row) => row.clerkSource)?.clerkSource ?? null }; cache.set(code, map); return map; }

export function countyNamed(name: string, code: CountyMapState = stateConfig().code): CountyShape | null { const want = name .trim().toLowerCase().replace(/\s+county$/, "");
  return stateMap(code).counties.find((county) => county.name.toLowerCase() === want) ?? null; }
type OutlineMap = { viewBox: string; districts: ProjectedDistrict[]; count: number };

export function outlineMap(postal: string): OutlineMap { const count = houseDistrictCodes(postal).length; try {
    const raw = JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", "cd119", `${postal}.json`), "utf8")) as unknown; if (!isCdFeatureCollection(raw)) return { viewBox: "0 0 1000 640", districts: [], count };
    const districts = projectCollection(raw, 1000, 1200, 8, true, true); const first = districts[0]; const viewBox = first ? `0 0 ${first.viewWidth.toFixed(1)} ${first.viewHeight.toFixed(1)}` : "0 0 1000 640";
    return { viewBox, districts: districts.sort((a, b) => a.district.localeCompare(b.district)), count }; } catch { return { viewBox: "0 0 1000 640", districts: [], count }; } }
export const US_MAP_VIEW = { width: 960, height: 600 } as const; export type UsStateShape = { postal: string; x: number; y: number; d: string }; export const US_STATE_SHAPES: readonly UsStateShape[] = shapes;
export const US_POSTALS: ReadonlySet<string> = new Set(shapes.map(shape => shape.postal));
