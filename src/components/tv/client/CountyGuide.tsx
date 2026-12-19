"use client";
import { countyRegion } from "@/components/GeoExplorer";
import { GeoMap } from "@/components/GeoMap";
import { Button, Chip, Select } from "@/components/ui";
import { districtText, useCounty, type GuideCounty } from "@/lib/hooks";
import { type ReactNode } from "react";
export function CountyGuide({ viewBox, counties, sets, stateName, quick, summary, }: { viewBox: string; counties: GuideCounty[]; sets: Record<string, ReactNode>; stateName: string; quick: readonly string[]; summary?: ReactNode; }) {
  const { pick, value, selected, shown, show, county } = useCounty(counties);
  if (shown.length && county) return <><h2>{county.name} County</h2><Button onClick={() => pick(value)}>Change county</Button>
    {summary}{sets.senate}{shown.map(id => <div key={id}>{sets[id]}</div>)}</>;
  return <section className="grid md:grid-cols-2 gap-6 mt-8"><div className="space-y-4">
    <Select label="Your county" value={value} onChange={pick} options={counties.map(row => ({ value: row.name, label: row.name }))} />
    <div>{quick.map(name => <Chip key={name} onClick={() => pick(name)}>{name}</Chip>)}</div>{county && <><p aria-live="polite">{districtText(county.districts)}</p>
      {county.districts.length > 1 && <p>Pick the district on your voter card. {county.districts.map(id =><Button key={id} onClick={() => show([id])}>District {id}</Button>)}</p>}
      <Button variant="primary" onClick={() => show(county.districts)}>Show my races</Button></>}
    </div><GeoMap kind="county" idBase="guide" label={stateName+" counties"} viewBox={viewBox} regions={counties.map(countyRegion)}
      selected={selected} onSelect={id => pick(counties.find(row => row.fips === id)!.name)} /></section>; }
