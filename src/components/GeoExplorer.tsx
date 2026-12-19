"use client";
import React, { useEffect, useState, type ReactNode } from "react";
import { GeoMap, GEO_TOKENS, type GeoMapProps } from "./GeoMap";
import { normalizeRegionId, districtLabel, type RegionKind, type GeoRegion } from "@/lib/region";
import { Select } from "./ui";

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
type Props = Omit<GeoMapProps, "selected" | "onSelect"> & {
  initial?: string | null; param?: string; selectLabel: string; placeholder?: string;
  panel: (id: string | null) => ReactNode; value?: string | null; onChange?: (id: string) => void; legend?: boolean;
};
export function GeoExplorer({ initial = null, param, selectLabel, placeholder, panel, value, onChange, legend = true, ...map }: Props) {
  const [local, select] = useGeoSelection(map.kind, initial, param, map.kind === "district" ? map.regions[0]?.id.slice(0, 2) : undefined);
  const active = value === undefined ? local : value;
  const change = onChange ?? select;
  const options = map.regions.map(row => ({ value: row.id, label: row.label })).sort((left, right) => left.label.localeCompare(right.label, "en", { numeric: true }));
  if (placeholder) options.unshift({ value: "", label: placeholder });
  return <div className="grid gap-6 lg:grid-cols-2 items-center">
    <div className="min-w-0">
      <Select label={selectLabel} value={active ?? ""} onChange={change} options={options} />
      <div aria-live="polite" className="mt-4 space-y-3">{panel(active)}</div>
    </div>
    <div className="min-w-0">
      <GeoMap {...map} selected={active} onSelect={change} />
      {legend && <div className="flex gap-4 flex-wrap mt-3 muted">
        {(["base", "featured", "selected"] as const).map(key => {
          if (key === "featured" && !map.regions.some(row => row.featured)) return null;
          const token = GEO_TOKENS[key];
          return <span key={key}><i className="inline-block size-4 border rounded-ui mr-2" style={{ background: token.fill, borderColor: token.stroke }} />
            {key === "selected" ? "Selected" : key === "base" ? selectLabel : map.kind === "state" ? "Full ballot guide" : "Candidates on file"}</span>;
        })}
      </div>}
    </div>
  </div>;
}
