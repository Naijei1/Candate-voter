"use client";
import { TextLink, DocumentLink, NavigationLink as Link } from "@/components/ui/TextLink"; import { Button, Select, Chip, ChipGroup, Input } from "@/components/ui";
import { countySlug } from "@/lib/local/slug"; import { useState, type ReactNode, useId } from "react"; import { ExtLink } from "@/components/tv/ExtLink"; import { Icon } from "@/components/ui/Icon";
import { useRouter } from "next/navigation"; import { type LocalCategory, LocalOffice } from "@/lib/local/index";
const ZOOMS = [1, 1.5, 2, 3];
export function ZoomBox({ children }: { children: ReactNode; }) { const [level, setLevel] = useState(0); return (<div className="relative mt-6">
      <div className="overflow-auto" role="region" tabIndex={0} aria-label="Map. Use the zoom buttons, then scroll to pan."> <div className="w-full" style={{ width: `${ZOOMS[level] * 100}%` }}>{children}</div> </div>
      <div className="flex justify-end gap-2 mt-2" role="group" aria-label="Zoom">
        <Button variant="icon" type="button" aria-label="Zoom in" disabled={level === ZOOMS.length - 1} onClick={() => setLevel((n) => Math.min(n + 1, ZOOMS.length - 1))} ><Icon name="plus" /></Button>
        <Button variant="icon" type="button" aria-label="Zoom out" disabled={level === 0} onClick={() => setLevel((n) => Math.max(n - 1, 0))} ><Icon name="minus" /></Button></div></div>); }
export type DistrictItem = { code: string; number: number; d: string; labelX: number; labelY: number; href: string; label: string; small?: boolean; };
export function DistrictPicker({ viewBox, title, districts, sets, after }: { viewBox: string; title: string; districts: DistrictItem[]; sets: Record<string, ReactNode>; after?: ReactNode; }) {
  const [active, setActive] = useState(districts[0]?.code ?? ""); return (<> <ZoomBox> <svg className="kymap w-full h-auto block" viewBox={viewBox} role="group" aria-label={title}>
          {districts.map((district) => (<DocumentLink key={district.code} href={district.href} aria-label={district.label} aria-current={active === district.code ? "true" : undefined} onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); setActive(district.code); }}>
              <path className={`district-shape none${active === district.code ? " on" : ""}`} d={district.d} fillRule="evenodd" /></DocumentLink>))}
          <g aria-hidden="true">{districts.map((district) => (<text key={district.code} className={`map-label${district.small ? " sm" : ""}${active === district.code ? " on" : ""}`} x={district.labelX} y={district.labelY}>{district.number || "AL"}</text>))}</g></svg>
      </ZoomBox> <div className={legendClasses}> <span><i className={swatchClasses} />House district</span> <span><i className="sw on inline-block size-4 rounded-ui" />Selected district</span>
        <span className="block mt-2 muted">Select a district on the map.</span> </div> {after}
      <div className="sec" aria-live="polite">{Object.entries(sets).map(([code, set]) => (<div key={code} hidden={code !== active}>{set}</div>))}</div> </>); }
export type CountyItem = { fips: string; name: string; d: string; districts: number[]; clerk: string | null; clerkUrl: string | null; };
function districtLine(districts: number[]): string { if (districts.length === 0) return "House district not in our records."; if (districts.length === 1) return `U.S. House District ${districts[0]}.`;
  return `U.S. House Districts ${districts.slice(0, -1).join(", ")} and ${districts[districts.length - 1]}.`; }
export function CountyPicker({ viewBox, counties, initial, statewide, rows, after, }: { viewBox: string; counties: CountyItem[]; initial: string; statewide: ReactNode; rows: Record<string, ReactNode>; after?: ReactNode; }) {
  const [fips, setFips] = useState(initial); const county = counties.find((item) => item.fips === fips) ?? counties[0]; if (!county) return null; return (<> <ZoomBox>
        <svg className="kymap w-full h-auto block" viewBox={viewBox} role="img" aria-label={`Map of ${counties.length} counties. ${county.name} County is selected.`}>
          {counties.map((item) => (<path key={item.fips} className={`county-shape none pick${item.fips === county.fips ? " on" : ""}`} d={item.d} onClick={() => setFips(item.fips)}><title>{`${item.name} County`}</title></path>))}</svg>
      </ZoomBox> <div className={legendClasses}><span><i className={swatchClasses} />County</span><span><i className="sw on inline-block size-4 rounded-ui" />Selected county</span></div> {after}
      <div className="sec grid gap-12">
        <div className="field"><Select label="County" id="cpick" value={county.fips} onChange={(value) => setFips(value)} options={[...counties.map((item) => ({ value: item.fips, label: item.name }))]} /></div>
        <div aria-live="polite"> <h2 className="sec-t">{county.name} County</h2>
          {county.clerk ? (<p className="mt-2">County clerk: {county.clerk}.{" "}{county.clerkUrl ? (<ExtLink href={county.clerkUrl} icon>Clerk’s website</ExtLink>) : null}</p>) : null}
          <p className="mt-2">{districtLine(county.districts)}</p>
          {county.districts.length > 1 ? <p className="p-3 rounded-card mt-3">This county is split between House districts. Your street address decides which one is yours.</p> : null}
          <div className="flex flex-col rounded-none overflow-hidden">{statewide}{county.districts.map((district) => (<div key={district}>{rows[String(district)]}</div>))}</div>
          <p className="mt-2"><TextLink href={`/ballot?county=${encodeURIComponent(county.name)}`}>Make these my races</TextLink></p>
          <p className="mt-2"><TextLink href={`/local/${countySlug(county.name)}`}>Local offices in {county.name} County</TextLink></p></div></div> </>); }
const legendClasses = "flex flex-wrap gap-3 mt-3 muted items-center";
const swatchClasses = "sw inline-block size-4 rounded-ui";
export function CountyJump({ counties, initial, label = "County" }: { counties: Array<{ name: string; slug: string; }>; initial?: string; label?: string; }) { const id = useId(); const router = useRouter();
  const [slug, setSlug] = useState(initial ?? counties[0]?.slug ?? ""); return (<form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (slug) router.push(`/local/${slug}`); }} >
      <div className="field"><Select label={label} id={id} value={slug} onChange={(value) => setSlug(value)} options={[...counties.map((county) => ({ value: county.slug, label: `${county.name} County` }))]} /></div>
      <Button variant="primary" type="submit">Open county</Button></form>); }
type Category = { id: LocalCategory; label: string; };
export function LocalOffices({ offices, categories, last }: { offices: LocalOffice[]; categories: ReadonlyArray<Category>; last?: ReactNode; }) { const [pick, setPick] = useState<LocalCategory | "all">("all");
  const used = categories.filter((category) => offices.some((office) => office.category === category.id)); const label = (id: LocalCategory) => categories.find((category) => category.id === id)?.label ?? id;
  const shown = offices.filter((office) => pick === "all" || office.category === pick); return (<div> <ChipGroup label="Show offices">
        <Chip count={offices.length} active={pick === "all"} onClick={() => setPick("all")}>All races</Chip>
        {used.map((category) => (<Chip key={category.id} count={offices.filter((office) => office.category === category.id).length} active={pick === category.id} onClick={() => setPick(category.id)} >{category.label}</Chip>))}
      </ChipGroup> <p className="sr" aria-live="polite">{shown.length} {shown.length === 1 ? "office" : "offices"} shown</p> <table className="rtab w-full mt-4">
        <thead><tr><th scope="col">Office</th><th scope="col">Type</th><th scope="col">Notes</th></tr></thead>
        <tbody>{shown.map((office) => (<tr key={office.id}><th scope="row">{office.name}</th><td data-label="Type">{label(office.category)}</td><td data-label="Notes">{office.note ?? ""}</td></tr>))}</tbody></table>
      {last && pick === "all" ? <div className="mt-4">{last}</div> : null}</div>); }
export type StateRow = { code: string; name: string; href: string; covered: boolean; };
function matches(row: StateRow, query: string): boolean { if (!query) return true; const words = `${row.name} ${row.code}`.toLowerCase();
  return words.split(" ").some((word) => word.startsWith(query)) || words.includes(query); }
export function StateFinder({ id, rows }: { id: string; rows: StateRow[]; }) { const [query, setQuery] = useState(""); const q = query.trim().toLowerCase(); const shown = rows.filter((row) => matches(row, q));
  return (<div className="flex flex-col gap-3">
      <div><Input leadingIcon="search" clearable label="Search states" id={`${id}-q`} type="search" placeholder="Type a state name…" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      <ul className="max-h-96 overflow-y-auto" id={id}> {rows.map((row) => (<li key={row.code} hidden={!shown.includes(row)}>
            <Link className="flex items-center flex-wrap gap-3 py-3" href={row.href}><b>{row.code}</b><span className="grow">{row.name}</span><span className="muted">{row.covered ? "Full guide" : "Federal records"}</span></Link></li>))}
      </ul> <p className="muted p-3" hidden={shown.length > 0} aria-live="polite">No state matches that name.</p></div>); }
