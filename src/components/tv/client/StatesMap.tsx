"use client";
import { GEO_TOKENS, GeoMap } from "@/components/GeoMap";
import { ZoomMap, useZoom } from "@/components/map/ZoomMap";
import type { GeoRegion } from "@/lib/region";
export type StateRow = { houseDistricts?: number; code: string; name: string; href: string; covered: boolean };
export type ShapeMap = { regions: GeoRegion[]; viewBox: string };
const KEY = [["featured", "Full ballot guide"], ["base", "Federal records"], ["selected", "Selected"]] as const;
export function MapKey() {
  return (
    <div className="geo-key">
      <p>Select a state on the map or in the list to zoom into its U.S. House districts.</p>
      <ul role="list" aria-label="Map key">
        {KEY.map(([key, label]) => (
          <li key={key}>
            <i aria-hidden="true" style={{ background: GEO_TOKENS[key].fill, borderColor: GEO_TOKENS[key].stroke }} />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
export function StatesMap({ map, rows, id }: { map: ShapeMap; rows: StateRow[]; id: string }) {
  const model = useZoom(id, rows, map);
  return (
    <ZoomMap model={model} aside={<MapKey />}>
      <GeoMap {...model.base} />
    </ZoomMap>
  );
}
