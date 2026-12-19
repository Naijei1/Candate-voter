"use client";
import { useId, useState, useEffect } from "react";
import type { ElectionMapData, MapDistrict } from "./view";
import type { ZipLookupPayload } from "./model";
import { normalizeRegionId } from "./region";
import { districtRegion } from "./useGeoSelection";
import type { StateRow } from "@/components/tv/client/Maps";
export type Level = "federal" | "officers" | "local";
export function zipSelection(payload: Pick<ZipLookupPayload, "state" | "districts">) {
  const postal = normalizeRegionId("state", payload.state);
  const district = postal && normalizeRegionId("district", payload.districts[0]?.district, postal);
  return { postal, district };
}
export function useElection(data: ElectionMapData, states: StateRow[]) {
  const base = useId().replace(/:/g, ""); const [zoomed, setZoomed] = useState(false);
  const [selected, setSelected] = useState<string>(data.state.code); const [level, setLevel] = useState<Level>("federal");
  const [fed, setFed] = useState<"house" | "senate">("house"); const regions = data.districts.map(row => ({ ...districtRegion(data.state.code, row.code, row), featured: row.people.length > 0 }));
  const [fromZip, setFromZip] = useState(false);
  const [district, setDistrict] = useState<string | null>(null);
  const active = district ?? regions[0]?.id;
  function chooseState(code: string) {
    setSelected(code);
    setFromZip(false);
    setDistrict(null);
  }
  useEffect(() => {
    function receive(event: Event) {
      const payload = (event as CustomEvent<ZipLookupPayload>).detail;
      const { postal, district: match } = zipSelection(payload);
      if (!postal) return;

      setSelected(postal);
      setFromZip(true);
      setDistrict(match);
      setLevel("federal");
      setFed("house");
      setZoomed(!!match);
    }
    window.addEventListener("vote:zip", receive);
    return () => window.removeEventListener("vote:zip", receive);
  }, []);
  const [county, setCounty] = useState(data.counties.find((row) => row.name === "Marshall")?.fips ?? data.counties[0]?.fips ?? "");
  const picked: MapDistrict | undefined = data.districts.find((row) => row.code === active?.slice(3));
  const pickedCounty = data.counties.find((row) => row.fips === county); const zoomIn = (code: string) => {
    if (code !== selected) chooseState(code); setFed("house"); setLevel("federal"); setZoomed(true);
    window.requestAnimationFrame(() => document.getElementById(base + "-tab-federal")?.focus());
  }; const chooseLevel = (next: Level) => {
    if (next !== "federal" && selected !== data.state.code) chooseState(data.state.code); setLevel(next);
    setZoomed(true);
  }; const back = () => {
    setZoomed(false);
    setFromZip(false);
    window.requestAnimationFrame(() => document.getElementById("home-map-" + selected)?.focus());
  }; const state = states.find((row) => row.code === selected);
  return { base, zoomed, setZoomed, selected, level, fed, setFed, regions, fromZip, district, setDistrict, active, chooseState, county, setCounty, picked, pickedCounty, zoomIn, chooseLevel, back, state };
}

import { districtMapFor } from "./actions";
import { useRef } from "react";
export function useDistricts(code: string, initial: string | null) {
  const heading = useRef<HTMLHeadingElement>(null); const [map, setMap] = useState<Awaited<ReturnType<typeof districtMapFor>>>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { if (!initial) heading.current?.focus(); }, [code, initial]);
  useEffect(() => {
    let current = true;
    districtMapFor(code).catch(() => null).then(result => { if (current) setMap(result); });
    return () => { current = false; }; }, [code, attempt]);
  function retry() { setMap(undefined); setAttempt(previous => previous + 1); }
  return { map, heading, retry };
}
