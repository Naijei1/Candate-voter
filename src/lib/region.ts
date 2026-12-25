import states from "../../data/states.json"; const facts = states.facts;
export type PostalCode = keyof typeof facts;
export const seatCounts: Record<string, number> = Object.fromEntries(Object.entries(facts).map(([code, row]) => [code, row.seats]));
export const senateClasses = states.CLASS_STATES;
export const electionHosts = () => Object.values(states.electionOffices.offices).map(href => new URL(href).hostname);
export function displayZone(code: PostalCode) {
  const row = facts[code];
  return "display" in row ? row.display : row.zones[0];
}
export type RegionKind = "state" | "district" | "county";
export type GeoRegion = { id: string; d: string; label: string; short?: string;
  x: number; y: number; hit?: number; featured?: boolean; href?: string; };
export const US_POSTALS: ReadonlySet<string> = new Set([...Object.keys(facts), "DC"]);
export function normalizeRegionId(kind: RegionKind, raw: string | number | null | undefined, state?: string): string | null {
  const value = String(raw ?? "").trim().toUpperCase();
  if (kind === "state") return US_POSTALS.has(value) ? value : null;
  const postal = state?.trim().toUpperCase();
  if (kind === "county") {
    if (/^\d{5}$/.test(value)) return value;
    if (!postal || !US_POSTALS.has(postal) || !/^\d{1,3}$/.test(value)) return null;
    const prefix = postal === "DC" ? "11" : facts[postal as keyof typeof facts].fips;
    return prefix + value.padStart(3, "0");
  }
  const match = /^(?:\d{4}-HOUSE-)?([A-Z]{2})-?(\d{1,2}|AL|AT-LARGE)$/.exec(value);
  const code = match?.[1] ?? postal; const suffix = match?.[2] ?? value;
  if (!code || !US_POSTALS.has(code) || postal && postal !== code) return null;
  const seats = facts[code as keyof typeof facts]?.seats;
  if (seats === 1 && /^(00?|AL|AT-LARGE)$/.test(suffix)) return code + "-00";
  if (!seats || seats === 1 || !/^\d{1,2}$/.test(suffix) || Number(suffix) < 1 || Number(suffix) > seats) return null;
  return code + "-" + suffix.padStart(2, "0");
  }
export const districtNumber = (id: string) => Number(id.slice(3));
export const districtLabel = (id: string) => districtNumber(id) ? "District " + districtNumber(id) : "At-large";
export const regionState = (id: string) => id.slice(0, 2);
export function nearestRegion(regions: GeoRegion[], id: string, [dx, dy]: [number, number]) {
  const origin = regions.find(row => row.id === id); if (!origin) return; let best = Infinity;
  let next: string | undefined; for (const row of regions) { const vx = row.x - origin.x;
    const vy = row.y - origin.y; const along = vx * dx + vy * dy; if (along <= 0) continue;
    const score = (vx * vx + vy * vy) / along; if (score < best) { best = score; next = row.id; } } return next; }
export function nearestHit(regions: GeoRegion[], x: number, y: number, reach: number): string | null {
  let best: string | null = null;
  let span = reach;
  for (const row of regions) {
    if (!row.hit) continue;
    const distance = Math.hypot(row.x - x, row.y - y);
    if (distance <= span) { span = distance; best = row.id; }
  }
  return best;
}
