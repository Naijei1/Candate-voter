"use client";
import { GeoMap } from "@/components/GeoMap";
import { GeoExplorer, countyRegion, districtRegion, useGeoSelection } from "@/components/GeoExplorer";
import { TextLink, Button, Icon } from "@/components/ui";
import { SelectMenu } from "@/components/select-menu";
import { countySlug, withBasePath } from "@/lib/client";
import { useState, type ReactNode } from "react";
import { sourceHost } from "@/components/tv/SourceText";
import { districtLine } from "@/lib/hooks";
import type { ShapeMap } from "./StatesMap";
export const openCounty = (slug: string) => location.assign(withBasePath(`/local/${slug}`));
const ZOOMS = [1, 1.5, 2, 3];
export function ZoomBox({ children }: { children: ReactNode; }) {
  const [level, setLevel] = useState(0); return (<div className="relative mt-6">
    <div className="overflow-auto" role="region" tabIndex={0} aria-label="Map. Use the zoom buttons, then scroll to pan."> <div className="w-full" style={{ width: `${ZOOMS[level] * 100}%` }}>{children}</div> </div>
    <div className="flex justify-end gap-2 mt-2" role="group" aria-label="Zoom">
      <Button variant="icon" type="button" aria-label="Zoom in" disabled={level === ZOOMS.length - 1} onClick={() => setLevel((n) => Math.min(n + 1, ZOOMS.length - 1))} ><Icon name="plus" /></Button>
      <Button variant="icon" type="button" aria-label="Zoom out" disabled={level === 0} onClick={() => setLevel((n) => Math.max(n - 1, 0))} ><Icon name="minus" /></Button></div></div>); }
export type DistrictItem = { code: string; number: number; d: string; labelX: number; labelY: number; href: string; label: string; featured?: boolean; small?: boolean; };
export function DistrictPicker({ postal, viewBox, title, districts, sets, after, headed, empty = <p>Candidates not in our records yet.</p> }: { postal: string; viewBox: string; title: string; districts: DistrictItem[]; sets: Record<string, ReactNode>; after?: ReactNode; headed?: boolean; empty?: ReactNode; }) {
  const regions = districts.map(row => ({ ...districtRegion(postal, row.code, row), href: row.href, featured: !!row.featured }));
  return <><GeoExplorer kind="district" idBase="house" label={title} viewBox={viewBox} regions={regions} initial={regions[0]?.id} param="district" selectLabel="U.S. House district" panel={id => {
    const region = regions.find(row => row.id === id);
    const set = region && sets[region.id.slice(3)];
    return region && <>{headed && set ? null : <h3>{region.label}</h3>}{set ?? empty}</>; }} />{after}</>; }
export type CountyItem = { fips: string; name: string; d: string; x: number; y: number; districts: number[]; clerk: string | null; clerkUrl: string | null; };

export function CountyPicker({ viewBox, counties, initial, statewide, rows, after, }: { viewBox: string; counties: CountyItem[]; initial: string; statewide: ReactNode; rows: Record<string, ReactNode>; after?: ReactNode; }) {
  const [fips, setFips] = useGeoSelection("county", initial, "county");
  const county = counties.find(row => row.fips === fips) ?? counties[0];
  if (!county) return null;
  return (<><ZoomBox><GeoMap kind="county" idBase="counties" label="Counties" viewBox={viewBox} regions={counties.map(countyRegion)} selected={county.fips} onSelect={setFips} /></ZoomBox>{after}
    <div className="sec grid gap-12">
      <div className="pick-w"><SelectMenu label="County" id="cpick" value={county.fips} onChange={setFips} options={counties.map((item) => ({ value: item.fips, label: item.name }))} /></div>
      <div aria-live="polite"> <h2 className="sec-t">{county.name} County</h2>
        {county.clerk ? (<p className="mt-2">County clerk: {county.clerk}.{sourceHost(county.clerkUrl) ? ` ${sourceHost(county.clerkUrl)}.` : ""}</p>) : county.clerkUrl && sourceHost(county.clerkUrl) ? (<p className="mt-2">County clerk: {sourceHost(county.clerkUrl)}.</p>) : null}
        <p className="mt-2">{districtLine(county.districts)}</p>
        {county.districts.length > 1 ? <p className="p-3 rounded-card mt-3">This county is split between House districts. Your street address decides which one is yours.</p> : null}
        <div className="flex flex-col rounded-none overflow-hidden">{statewide}{county.districts.map((district) => (<div key={district}>{rows[String(district)]}</div>))}</div>
        <p className="mt-2"><TextLink href={`/ballot?county=${encodeURIComponent(county.name)}`}>Make these my races</TextLink></p>
        <p className="mt-2"><TextLink href={`/local/${countySlug(county.name)}`}>Local offices in {county.name} County</TextLink></p></div></div> </>); }
export function CountyJump({ counties, initial, label = "County" }: { counties: Array<{ name: string; slug: string; }>; initial?: string; label?: string; }) {
  const [slug, setSlug] = useState(initial ?? counties[0]?.slug ?? ""); return (<form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (slug) openCounty(slug); }} >
    <div className="pick-w"><SelectMenu label={label} value={slug} onChange={setSlug} options={counties.map((county) => ({ value: county.slug, label: `${county.name} County` }))} /></div>
    <Button variant="primary" type="submit">Open county</Button></form>); }
export function SenateMap({ map }: { map: ShapeMap; }) {
  const [selected, select] = useGeoSelection("county", null); const county = map.regions.find(row => row.id === selected);
  return ( <ZoomBox><GeoMap {...map} kind="county" label="U.S. Senate race" idBase="senate" selected={selected} onSelect={select} />
      <p aria-live="polite">{county ? county.label + " County votes" : "Every county votes"} in the U.S. Senate race.</p></ZoomBox> ); }
