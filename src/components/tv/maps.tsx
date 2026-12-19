"use client";
import { GeoMap } from "@/components/GeoMap";
import { GeoExplorer, countyRegion, districtRegion, useGeoSelection } from "@/components/GeoExplorer";
import { type GeoRegion } from "@/lib/region";
import { TextLink, Button, Select, Chip, ChipGroup, Icon, Input } from "@/components/ui";
import { countySlug, withBasePath, stateName } from "@/lib/client";
import { useState, type ReactNode } from "react";
import { ExtLink } from "@/components/tv/ExtLink";
import { type LocalCategory, type LocalOffice } from "@/lib/officials";
import { districtLine, useDistricts, useZip, type Match } from "@/lib/hooks";
import { type ZipRace } from "@/lib/view";
const openCounty = (slug: string) => location.assign(withBasePath(`/local/${slug}`));
const ZOOMS = [1, 1.5, 2, 3];
export function ZoomBox({ children }: { children: ReactNode; }) {
  const [level, setLevel] = useState(0); return (<div className="relative mt-6">
    <div className="overflow-auto" role="region" tabIndex={0} aria-label="Map. Use the zoom buttons, then scroll to pan."> <div className="w-full" style={{ width: `${ZOOMS[level] * 100}%` }}>{children}</div> </div>
    <div className="flex justify-end gap-2 mt-2" role="group" aria-label="Zoom">
      <Button variant="icon" type="button" aria-label="Zoom in" disabled={level === ZOOMS.length - 1} onClick={() => setLevel((n) => Math.min(n + 1, ZOOMS.length - 1))} ><Icon name="plus" /></Button>
      <Button variant="icon" type="button" aria-label="Zoom out" disabled={level === 0} onClick={() => setLevel((n) => Math.max(n - 1, 0))} ><Icon name="minus" /></Button></div></div>); }
export type DistrictItem = { code: string; number: number; d: string; labelX: number; labelY: number; href: string; label: string; featured?: boolean; small?: boolean; };
export function DistrictPicker({ postal, viewBox, title, districts, sets, after }: { postal: string; viewBox: string; title: string; districts: DistrictItem[]; sets: Record<string, ReactNode>; after?: ReactNode; }) {

  const regions = districts.map(row => ({ ...districtRegion(postal, row.code, row), href: row.href, featured: !!row.featured }));
  return <><GeoExplorer kind="district" idBase="house" label={title} viewBox={viewBox} regions={regions} initial={regions[0]?.id} param="district" selectLabel="U.S. House district" panel={id => {
    const region = regions.find(row => row.id === id);
    return region && <><h3>{region.label}</h3>{sets[region.id.slice(3)] ?? <p>Candidates not in our records yet.</p>}</>; }} />{after}</>; }
export type CountyItem = { fips: string; name: string; d: string; x: number; y: number; districts: number[]; clerk: string | null; clerkUrl: string | null; };

export function CountyPicker({ viewBox, counties, initial, statewide, rows, after, }: { viewBox: string; counties: CountyItem[]; initial: string; statewide: ReactNode; rows: Record<string, ReactNode>; after?: ReactNode; }) {
  const [fips, setFips] = useGeoSelection("county", initial, "county");
  const county = counties.find(row => row.fips === fips) ?? counties[0];
  if (!county) return null;
  return (<><ZoomBox><GeoMap kind="county" idBase="counties" label="Counties" viewBox={viewBox} regions={counties.map(countyRegion)} selected={county.fips} onSelect={setFips} /></ZoomBox>{after}
    <div className="sec grid gap-12">
      <div className="field"><Select label="County" id="cpick" value={county.fips} onChange={(value) => setFips(value)} options={[...counties.map((item) => ({ value: item.fips, label: item.name }))]} /></div>
      <div aria-live="polite"> <h2 className="sec-t">{county.name} County</h2>
        {county.clerk ? (<p className="mt-2">County clerk: {county.clerk}.{" "}{county.clerkUrl ? (<ExtLink href={county.clerkUrl} icon>Clerk’s website</ExtLink>) : null}</p>) : null}
        <p className="mt-2">{districtLine(county.districts)}</p>
        {county.districts.length > 1 ? <p className="p-3 rounded-card mt-3">This county is split between House districts. Your street address decides which one is yours.</p> : null}
        <div className="flex flex-col rounded-none overflow-hidden">{statewide}{county.districts.map((district) => (<div key={district}>{rows[String(district)]}</div>))}</div>
        <p className="mt-2"><TextLink href={`/ballot?county=${encodeURIComponent(county.name)}`}>Make these my races</TextLink></p>
        <p className="mt-2"><TextLink href={`/local/${countySlug(county.name)}`}>Local offices in {county.name} County</TextLink></p></div></div> </>); }
export function CountyJump({ counties, initial, label = "County" }: { counties: Array<{ name: string; slug: string; }>; initial?: string; label?: string; }) {
  const [slug, setSlug] = useState(initial ?? counties[0]?.slug ?? ""); return (<form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (slug) openCounty(slug); }} >
    <div className="field"><Select label={label} value={slug} onChange={(value) => setSlug(value)} options={[...counties.map((county) => ({ value: county.slug, label: `${county.name} County` }))]} /></div>
    <Button variant="primary" type="submit">Open county</Button></form>); }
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
export type StateRow = { houseDistricts?: number; code: string; name: string; href: string; covered: boolean; };

type ShapeMap = { regions: GeoRegion[]; viewBox: string; };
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
export function LocalMap({ map, initial, guide = false, panels }: { map: ShapeMap; initial: string; guide?: boolean; panels?: Record<string, ReactNode>; }) {

  if (guide) return <GeoMap {...map} kind="county" label="Counties" idBase="local" selected={initial} onSelect={id => openCounty(countySlug(map.regions.find(row => row.id === id)!.label))} />;
  return <GeoExplorer {...map} kind="county" label="Counties" idBase="local" initial={initial} param="county" selectLabel="County" panel={id => {
    const row = map.regions.find(item => item.id === id);
    return row && <><h3>{row.label} County</h3>{panels?.[row.id]}<Button variant="primary" href={"/local/" + countySlug(row.label)}>Open {row.label} County guide</Button></>; }} />; }

export function SenateMap({ map }: { map: ShapeMap; }) {
  const [selected, select] = useGeoSelection("county", null); const county = map.regions.find(row => row.id === selected);
  return ( <ZoomBox><GeoMap {...map} kind="county" label="U.S. Senate race" idBase="senate" selected={selected} onSelect={select} />
      <p aria-live="polite">{county ? county.label + " County votes" : "Every county votes"} in the U.S. Senate race.</p></ZoomBox> ); }
type Props = { state: StateRow; back: () => void; initial?: string | null; };

export function FederalMap({ state, back, initial = null }: Props) {
  const { map, heading, retry } = useDistricts(state.code, initial);
  return <div className="mt-8 space-y-4"><h3 ref={heading} tabIndex={-1}>{state.name}</h3>
    {map && <GeoExplorer {...map} kind="district" idBase="federal" label={state.name + " congressional districts"}
      selectLabel="U.S. House district" initial={initial ?? map.regions[0]?.id} panel={id => {
        const row = map.regions.find(item => item.id === id);
        return row && <><h4>{row.label}</h4>{row.href && <Button variant="primary" href={row.href}>{row.label} race</Button>}
          {row.candidates.length ? <ul>{row.candidates.map(person => <li key={person.id}>{person.name} · {person.party}</li>)}</ul>
            : <p>Candidates for {row.label} are not in our records yet.</p>}</>; }} />}
    {map === undefined && <p role="status">Loading districts…</p>}
    {map === null && <p>We couldn’t load this district map. <Button onClick={retry}>Try again</Button></p>}
    {!state.covered && <p>County ballots are coming next.</p>}
    <Button variant="primary" href={state.href}>Open {state.name}</Button><Button variant="ghost" onClick={back}>Back to the U.S. map</Button></div>; }
export function MatchView({ match, races, onClear }: { match: Match; races: Record<string, ZipRace>; onClear?: () => void; }) { return (<div className="card mt-3" role="status">
    <p className="flex items-center gap-2 flex-wrap"><Icon name="pin" size="sm" /><b>{match.label}</b>{onClear ? (<Button variant="ghost" size="sm" type="button" onClick={onClear}>Clear</Button>) : null}</p>
    <ul>{("outside" in match ? match.races : match.raceIds.map(raceId => ({ raceId, title: races[raceId].title }))).map(row =>
      <li key={row.raceId}><TextLink href={`/races/${row.raceId}`}>{row.title}</TextLink></li>)}</ul>
    {"outside" in match ? <TextLink href={`/states/${match.outside.toLowerCase()}`}>{stateName(match.outside)} federal records</TextLink>
      : <Button href="/ballot">Kentucky ballot guide</Button>}</div>); }
export function ZipFinder({ cycle, races, id = "zip" }: { cycle: number; races: Record<string, ZipRace>; id?: string; }) {
  const { value, setValue, match, setMatch, pending, setPending, error, setError, flight, inputRef, submit } = useZip(cycle, races);
  return (<div className="max-w-xl my-6"> <form className="zip-fields flex gap-3 flex-wrap items-end" onSubmit={(event) => { event.preventDefault(); if (!pending) void submit(); }} >
    <Input ref={inputRef} leadingIcon="pin" clearable
      hideLabel label="ZIP code" id={`${id}-in`} name="zip" value={value} inputMode="numeric" autoComplete="postal-code" enterKeyHint="go" maxLength={10} placeholder="ZIP code, e.g. 42025" aria-invalid={error ? true : undefined} aria-describedby={`${id}-out`} onChange={(event) => {
        setError(null); flight.current += 1; setPending(false); setMatch(null); setValue(event.target.value.replace(/[^\d-]/g, "").slice(0, 10)); }} />
    <Button variant="primary" size="sm" type="submit" loading={pending}>{pending ? "Looking…" : "Find my races"}</Button> </form> <div id={`${id}-out`} aria-live="polite">
      {error ? (<p className="err">{error} <TextLink href="/states">Pick a state</TextLink></p>) : null}
      {match ? <MatchView match={match} races={races} onClear={() => { setMatch(null); setValue(""); inputRef.current?.focus(); }} /> : null}</div></div>); }
