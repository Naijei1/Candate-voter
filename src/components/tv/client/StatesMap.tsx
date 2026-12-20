"use client";
import { GeoMap } from "@/components/GeoMap";
import { ZoomMap, useZoom } from "@/components/map/ZoomMap";
import type { GeoRegion } from "@/lib/region";
export type StateRow = {
  houseDistricts?: number;
  code: string;
  name: string;
  href: string;
  covered: boolean;
};

export type ShapeMap = { regions: GeoRegion[]; viewBox: string };
export function StatesMap({ map, rows, id }: { map: ShapeMap; rows: StateRow[]; id: string }) {
  const model = useZoom(id, rows, map);
  return (
    <ZoomMap model={model}>
      <GeoMap {...model.base} />
    </ZoomMap>
  );
}
