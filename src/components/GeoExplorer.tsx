"use client";
import React, { type ReactNode } from "react"; import { GEO_TOKENS, GeoMap, type GeoMapProps } from "./GeoMap"; import { SelectMenu } from "./select-menu";

import { useGeoSelection } from "@/lib/hooks"; export { countyRegion, districtRegion, useGeoSelection } from "@/lib/hooks";
type Props = Omit<GeoMapProps, "selected" | "onSelect"> & { initial?: string | null; param?: string; selectLabel: string; placeholder?: string;
  panel: (id: string | null) => ReactNode; value?: string | null; onChange?: (id: string) => void; legend?: boolean; };
export function GeoExplorer({ initial = null, param, selectLabel, placeholder, panel, value, onChange, legend = true, ...map }: Props) {
  const [local, select] = useGeoSelection(map.kind, initial, param, map.kind === "district" ? map.regions[0]?.id.slice(0, 2) : undefined);
  const active = value === undefined ? local : value; const change = onChange ?? select;
  const options = map.regions.map(row => ({ value: row.id, label: row.label })).sort((left, right) => left.label.localeCompare(right.label, "en", { numeric: true }));
  if (placeholder) options.unshift({ value: "", label: placeholder });
  return <div className="geo-x grid gap-6 lg:grid-cols-2 items-start"><div className="min-w-0 lg:sticky lg:top-[84px]"><SelectMenu label={selectLabel} value={active ?? ""} onChange={change} options={options} />
      <div aria-live="polite" className="mt-4 space-y-3">{panel(active)}</div></div><div className="min-w-0"><GeoMap {...map} selected={active} onSelect={change} />
      {legend && <div className="flex gap-4 flex-wrap mt-3 muted">{(["base", "featured", "selected"] as const).map(key => {
          if (key === "featured" && !map.regions.some(row => row.featured)) return null;
          const token = GEO_TOKENS[key];
          return <span key={key}><i className="inline-block size-4 border rounded-ui mr-2" style={{ background: token.fill, borderColor: token.stroke }} />
            {key === "selected" ? "Selected" : key === "base" ? selectLabel : map.kind === "state" ? "Full ballot guide" : "Candidates on file"}</span>; })}</div>}</div></div>; }
