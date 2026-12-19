"use client";
import { countyRegion } from "@/components/GeoExplorer"; import { GeoMap } from "@/components/GeoMap"; import { usePlace } from "@/components/tv/client/Follow";
import { Button, Chip, Select, TextLink, Tabs as UiTabs } from "@/components/ui"; import { placeHref, placeName } from "@/lib/device";
import { districtText, useCounty, type GuideCounty } from "@/lib/useCounty"; import { useEffect, useState, type ReactNode } from "react";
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
export type TabPanel = { id: string; label: string; panel: ReactNode; };
export function Tabs({ label, tabs, param = "tab", listClass = "tabs", aliases, }: { label: string; tabs: TabPanel[]; param?: string; listClass?: string; aliases?: Record<string, string>; }) {
  const [active, setActive] = useState(tabs[0]?.id ?? ""); useEffect(() => { const sync = () => { const params=new URLSearchParams(location.search);
      const raw = params.get(param) ?? (param==="view" && params.has("district") ? "congressional" : null); const wanted = raw && aliases?.[raw] ? aliases[raw] : raw;
      setActive(tabs.some((tab) => tab.id === wanted) ? (wanted as string) : (tabs[0]?.id ?? "")); }; sync(); window.addEventListener("popstate", sync); return () => window.removeEventListener("popstate", sync);
  }, [tabs, param, aliases]); const choose = (id: string) => { setActive(id); const url = new URL(location.href); if (id === tabs[0]?.id && !url.searchParams.has("district")) url.searchParams.delete(param); else url.searchParams.set(param, id);
    history.replaceState(history.state, "", url); }; return <UiTabs label={label} tabs={tabs} idBase="pn" value={active} onChange={choose} variant={listClass === "seg" ? "segmented" : "underline"} />; }
export type MoneyRace = { key: string; label: string; };
export function MoneyFilter({ races, sets }: { races: MoneyRace[]; sets: Record<string, ReactNode>; }) { const place = usePlace(); const [shown, setShown] = useState<string[]>(["senate"]);
  useEffect(() => { setShown(place ? ["senate", ...place.d.map(String)] : ["senate"]); }, [place]); const toggle = (key: string) => setShown((now) => (now.includes(key) ? now.filter((row) => row !== key) : [...now, key]));
  return (<> <div className="grid gap-3 my-4">
        {place ? (<p>Showing races for <b>{placeName(place)}</b>. <TextLink href="/ballot?change=1">Change county</TextLink></p>) : (<p className="flex flex-wrap items-center gap-3"><Chip href={placeHref(null)}>Pick your county</Chip><span>to see only your races.</span></p>)}
        <div className="quick flex flex-wrap gap-3 items-center" role="group" aria-label="Races shown">{races.map((race) => (<Chip key={race.key} active={shown.includes(race.key)} onClick={() => toggle(race.key)}>{race.label}</Chip>))}</div>
      </div> {races.filter((race) => shown.includes(race.key)).map((race) => (<div key={race.key}>{sets[race.key]}</div>))} {shown.length === 0 ? <p className="missing-record">Pick a race above.</p> : null} </>); }
