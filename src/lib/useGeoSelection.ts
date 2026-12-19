"use client";
import { useState, useEffect } from "react";
import { normalizeRegionId, districtLabel, type RegionKind, type GeoRegion } from "@/lib/region";
export function useGeoSelection(kind: RegionKind, initial: string | null, param?: string, postal?: string) {
  const normalize = (raw: string | number | null) => normalizeRegionId(kind, raw, postal);
  const [value, setValue] = useState(() => normalize(initial));
  useEffect(() => {
    if (!param) return;
    const id = normalizeRegionId(kind, new URLSearchParams(location.search).get(param), postal);
    if (id) setValue(id);
  }, [kind, param, postal]);
  function select(raw: string | number | null) {
    const id = normalize(raw);
    setValue(id);
    if (!param) return;
    const url = new URL(location.href);
    if (id) url.searchParams.set(param, id);
    else url.searchParams.delete(param);
    history.replaceState(history.state, "", url);
  }
  return [value, select] as const;
}
export function districtRegion(postal: string, code: string, row: { d: string; labelX: number; labelY: number; }): GeoRegion {
  const id = normalizeRegionId("district", code, postal)!;
  return { id, label: districtLabel(id), short: String(Number(code) || "AL"), d: row.d, x: row.labelX, y: row.labelY };
}
export function countyRegion(row: { fips: string; name: string; d: string; x: number; y: number; }): GeoRegion {
  return { id: normalizeRegionId("county", row.fips)!, label: row.name, d: row.d, x: row.x, y: row.y };
}
