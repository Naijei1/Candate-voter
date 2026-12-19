"use client";
import { useState, useEffect } from "react";
import { readPlace, savePlace } from "./device";
export type GuideCounty = { fips: string; name: string; d: string; x:number; y:number; districts: number[]; clerkUrl: string | null; };
function canon(counties: GuideCounty[], value: string): GuideCounty | null { const want = value.trim().toLowerCase().replace(/\s+county$/, ""); return counties.find((county) => county.name.toLowerCase() === want) ?? null; }
export function districtText(districts: number[]): string { return districts.length > 1 ? `House Districts ${districts.join(" and ")}` : `House District ${districts[0]}`; }
function setParams(county: string | null, district: number | null) { const url = new URL(location.href); url.searchParams.delete("change");
  if (county) url.searchParams.set("county", county); else url.searchParams.delete("county"); if (district) url.searchParams.set("d", String(district)); else url.searchParams.delete("d");
  history.replaceState(history.state, "", url); }
export function useCounty(counties: GuideCounty[]) {
  const [value, setValue] = useState(""), [shown, setShown] = useState<number[]>([]);
  const county = canon(counties, value), selected = county?.fips ?? "";
  function pick(name: string) { setValue(name); setShown([]); setParams(name, null); }
  function show(districts: number[]) {
    if (!county) return;
    savePlace(county.name, districts);
    setParams(county.name, districts.length === 1 ? districts[0] : null);
    setShown(districts);
  }
  useEffect(() => {
    const query = new URLSearchParams(location.search), saved = readPlace();
    if (query.has("change")) return;
    const county = canon(counties, query.get("county") ?? saved?.c ?? "");
    if (!county) return;
    const district = Number(query.get("d"));
    setValue(county.name);
    if (county.districts.includes(district)) setShown([district]);
    else if (saved?.c === county.name) setShown(saved.d.filter(id => county.districts.includes(id)));
    else if (county.districts.length === 1) setShown(county.districts);
  }, [counties]);
  return { pick, value, selected, shown, show, county };
}

export function districtLine(districts: number[]): string {
  if (districts.length === 0) return "House district not in our records."; if (districts.length === 1) return `U.S. House District ${districts[0]}.`;
  return `U.S. House Districts ${districts.slice(0, -1).join(", ")} and ${districts[districts.length - 1]}.`; }

