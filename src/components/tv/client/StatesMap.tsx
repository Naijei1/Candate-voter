"use client";
import { FederalMap } from "./FederalMap";
import { GeoExplorer, useGeoSelection } from "@/components/GeoExplorer";
import { type GeoRegion } from "@/lib/region";
import { TextLink, Button } from "@/components/ui";
import { useState } from "react";
export type StateRow = { houseDistricts?: number; code: string; name: string; href: string; covered: boolean; };

export type ShapeMap = { regions: GeoRegion[]; viewBox: string; };
export function StatesMap({ map, rows, id }: { map: ShapeMap; rows: StateRow[]; id: string; }) {
  const [zoom, setZoom] = useState<string>(); const [selected, select] = useGeoSelection("state", null, "state");
  const state = rows.find(row => row.code === zoom);
  if (state) return <FederalMap state={state} back={() => { setZoom(undefined);
    window.requestAnimationFrame(() => document.getElementById(id + "-" + state.code)?.focus()); }} />;
  return <GeoExplorer {...map} kind="state" idBase={id} label="United States" selectLabel="State" placeholder="Choose a state"
    value={selected} onChange={select} onZoom={setZoom} panel={code => {
      const row = rows.find(item => item.code === code);
      return row && <><h2>{row.name}</h2><p>{row.covered ? "Full ballot guide" : "Members of Congress, FEC filings and local offices"}</p>
        <Button variant="primary" href={row.href}>Open {row.name}</Button><Button variant="secondary" onClick={() => setZoom(row.code)}>Zoom into {row.name}</Button>
        <div className="flex gap-3">{["races", "delegation", "local"].map(anchor => <TextLink key={anchor} href={row.href + "#" + anchor}>{anchor}</TextLink>)}</div></>; }} />; }
