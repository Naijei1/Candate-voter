"use client";
import { GeoMap } from "@/components/GeoMap";
import { GeoExplorer } from "@/components/GeoExplorer";
import { Button, Chip, ChipGroup } from "@/components/ui";
import { countySlug } from "@/lib/client";
import { useState, type ReactNode } from "react";
import { type LocalCategory, type LocalOffice } from "@/lib/officials";
import type { ShapeMap } from "./StatesMap";
import { openCounty } from "./StatePickers";
type Category = { id: LocalCategory; label: string; };
export function LocalOffices({ offices, categories, last }: { offices: LocalOffice[]; categories: ReadonlyArray<Category>; last?: ReactNode; }) {
  const [pick, setPick] = useState<LocalCategory | "all">("all");
  const used = categories.filter((category) => offices.some((office) => office.category === category.id)); const label = (id: LocalCategory) => categories.find((category) => category.id === id)?.label ?? id;
  const shown = offices.filter((office) => pick === "all" || office.category === pick); return (<div> <ChipGroup label="Show offices">
    <Chip count={offices.length} active={pick === "all"} onClick={() => setPick("all")}>All races</Chip>
    {used.map((category) => (<Chip key={category.id} count={offices.filter((office) => office.category === category.id).length} active={pick === category.id} onClick={() => setPick(category.id)} >{category.label}</Chip>))}
  </ChipGroup> <p className="sr" aria-live="polite">{shown.length} {shown.length === 1 ? "office" : "offices"} shown</p> <table className="rtab w-full mt-4">
      <thead><tr><th scope="col">Office</th><th scope="col">Type</th><th scope="col">Notes</th></tr></thead>
      <tbody>{shown.map((office) => (<tr key={office.id}><th scope="row">{office.name}</th><td data-label="Type">{label(office.category)}</td><td data-label="Notes">{office.note ?? ""}</td></tr>))}</tbody></table>
    {last && pick === "all" ? <div className="mt-4">{last}</div> : null}</div>); }
export function LocalMap({ map, initial, guide = false, panels }: { map: ShapeMap; initial: string; guide?: boolean; panels?: Record<string, ReactNode>; }) {

  if (guide) return <GeoMap {...map} kind="county" label="Counties" idBase="local" selected={initial} onSelect={id => openCounty(countySlug(map.regions.find(row => row.id === id)!.label))} />;
  return <GeoExplorer {...map} kind="county" label="Counties" idBase="local" initial={initial} param="county" selectLabel="County" panel={id => {
    const row = map.regions.find(item => item.id === id);
    return row && <><h3>{row.label} County</h3>{panels?.[row.id]}<Button variant="primary" href={"/local/" + countySlug(row.label)}>Open {row.label} County guide</Button></>; }} />; }

