"use client";
import { countyRegion } from "@/components/GeoExplorer"; import { GeoMap } from "@/components/GeoMap"; import { FederalMap } from "@/components/tv/client/home/FederalMap";
import { ExtLink } from "@/components/tv/ExtLink"; import { Button, Chip, Icon, NavigationLink as Link, Select, TextLink, Tabs as UiTabs } from "@/components/ui";
import { type GeoRegion } from "@/lib/region"; import { countySlug, withBasePath } from "@/lib/client"; import type { HomePerson, MapOfficer, ElectionMapData } from "@/lib/view";
import { useRef, useState, type ReactNode } from "react"; import type { StateRow as GeoState } from "../Maps";

import { useElection, type Level } from "@/lib/hooks"; import { useFilm, useOffscreen } from "@/lib/hooks";
const LEVELS: Array<{ id: Level; label: string; }> = [{ id: "federal", label: "Federal" }, { id: "officers", label: "State Officers" }, { id: "local", label: "Local" },];
function Person({ person }: { person: HomePerson | MapOfficer }) {
  const info = <>{person.photo && <img className="portrait w-10 h-10 rounded-ui" src={person.photo} alt="" loading="lazy" width={40} height={40} />}
    <span>{"office" in person && <span className="muted block">{person.office}</span>}<b>{person.name}</b>
      <span className={`pt font-semibold ${person.party}`}>{person.partyTag}</span></span>{"won" in person && person.won && <span className="won">Won</span>}</>;
  return <li className="flex items-center gap-3 p-3">{"href" in person ? <Link className="flex items-center gap-3" href={person.href}>{info}</Link> : info}</li>;
}
export { zipSelection } from "@/lib/hooks";
export function ElectionMap({ data, states, usMap }: { data: ElectionMapData; states: GeoState[]; usMap: { regions: GeoRegion[]; viewBox: string; }; }) {
  const { base, zoomed, setZoomed, selected, level, fed, setFed, regions, fromZip, district, setDistrict, active, chooseState, county, setCounty, picked, pickedCounty, zoomIn, chooseLevel, back, state } = useElection(data, states);
  const overview = zoomed && fromZip && ( <div className="max-w-sm mx-auto"><GeoMap kind="state" idBase="home-map" label="United States" {...usMap} selected={selected}
        onSelect={code => { chooseState(code); setZoomed(false); }} onZoom={zoomIn} /></div> );
  if (zoomed && state && !state.covered) return <>{overview}<FederalMap key={selected + district} initial={district} state={state} back={back} /></>; const panelId = `${base}-panel`; return (<>{overview}<div className={`grid gap-6 mt-8 lg:grid-cols-2 items-center${zoomed ? " zoomed" : ""}`}>
    <div> <UiTabs idBase={base} label="Level of government" tabs={[...LEVELS]} value={level} onChange={id => chooseLevel(id as Level)} panelId={zoomed ? panelId : undefined} />
      {!zoomed ? (<div className="map-panel mt-5 p-5" aria-live="polite"> <p className="font-semibold muted">{state && !state.covered ? "Federal records" : "Full ballot guide"}</p>
        <h3 className="font-semibold my-4">{state?.name ?? data.state.name}</h3> {!state || state.covered ? (<>
          <p className="muted mb-4">{data.state.houseDistricts} U.S. House districts · 1 Senate race · {data.state.counties} counties</p>
          <Button variant="primary" size="sm" type="button" onClick={() => zoomIn(data.state.code)}>Zoom into {data.state.name}<Icon name="arrow" size="sm" /></Button>
        </>) : (<><p className="muted mb-4">{state.houseDistricts} U.S. House {state.houseDistricts === 1 ? "district" : "districts"}</p><Button variant="primary" onClick={() => zoomIn(state.code)}>Zoom into {state.name}</Button><Button variant="ghost" size="sm" href={state.href}>Open {state.name}</Button></>)}
      </div>) : (<div className="mt-5 card space-y-4" id={panelId} role="tabpanel" aria-labelledby={`${base}-tab-${level}`} aria-live="polite"> {level !== "local" && (level === "officers" || fed === "senate") && <Select label="County" value={county} onChange={setCounty} options={data.counties.map(row => ({ value: row.fips, label: row.name }))} />}
        {level === "federal" ? (<>
          <div className="flex flex-wrap gap-3 mb-4" role="group" aria-label="Federal races"><Chip active={fed === "house"} onClick={() => setFed("house")}>House districts</Chip><Chip active={fed === "senate"} onClick={() => setFed("senate")}>Senate race</Chip></div>
          {fed === "house" && !picked && fromZip ? <Select label="U.S. House district" value="" onChange={setDistrict} options={[{ value: "", label: "Choose a district" }, ...regions.map(row => ({ value: row.id, label: row.label }))]} /> : null}
          {fed === "house" && picked ? (<><Select label="U.S. House district" value={active ?? ""} onChange={setDistrict} options={[...(active ? [] : [{ value: "", label: "Choose a district" }]), ...regions.map(row => ({ value: row.id, label: row.label }))]} /><h3 className={emHClasses}><TextLink href={picked.raceId ? `/races/${picked.raceId}` : data.state.href}>{picked.title}</TextLink></h3><ul className="grid gap-2" role="list">{picked.people.map((person) => (<Person key={person.id} person={person} />))}</ul></>) : null}
          {fed === "senate" && data.senate ? (<> <h3 className={emHClasses}><TextLink href={`/races/${data.senate.raceId}`}>{data.senate.title}, {data.state.cycle}</TextLink></h3>
            {data.senate.subtitle ? <p className="muted mb-4">{data.senate.subtitle}</p> : null}
            <ul className="grid gap-2" role="list">{data.senate.people.map((person) => (<Person key={person.id} person={person} />))}</ul> <h3 className="font-semibold my-4 sm">Senators now</h3>
            <ul className="grid gap-2" role="list">{data.senators.map((row) => (<Person key={row.id} person={row} />))}</ul> </>) : null} </>) : null} {level === "officers" ? (<>
              <h3 className={emHClasses}>Statewide officers</h3> <p className="muted mb-4">Next election: November 2027. Candidate filings for 2027 are not in our records yet.</p>
              <ul className="grid gap-3 sm:grid-cols-2" role="list">{data.officers.map((row) => (<Person key={row.id} person={row} />))}</ul>
              <p className="flex flex-wrap gap-3"><TextLink href="/officeholders">Who holds office now</TextLink></p> </>) : null} {level === "local" && pickedCounty ? (<>
                <div className="field"><Select label="County" id={`${base}-county`} value={county} onChange={(value) => setCounty(value)} options={[...data.counties.map((row) => ({ value: row.fips, label: row.name }))]} /></div>
                <h3 className={emHClasses}>{pickedCounty.name} County</h3>
                <p className="muted mb-4">Votes for U.S. Senate and {pickedCounty.districts.length > 1 ? `U.S. House Districts ${pickedCounty.districts.join(" and ")}` : `U.S. House District ${pickedCounty.districts[0]}`}.</p>
                <p>Local candidates, such as school board, jailer, clerk and mayor, are not in our records yet.</p> <p className="flex flex-wrap gap-3">
                  <TextLink href={`/local/${countySlug(pickedCounty.name)}`}>{pickedCounty.name} County’s local offices</TextLink>
                  <TextLink href={`/ballot?county=${encodeURIComponent(pickedCounty.name)}`}>See {pickedCounty.name} County’s federal races</TextLink>
                  {pickedCounty.clerkUrl ? (<ExtLink href={pickedCounty.clerkUrl} icon>County clerk</ExtLink>) : null}</p> </>) : null}
        <Button variant="ghost" size="sm" className="mt-3 muted" type="button" onClick={back} ><Icon name="left" size="sm" />Back to the U.S. map</Button> </div>)} </div> <div className="min-w-0">
      {zoomed ? level === "federal" && fed === "house" ?
        <GeoMap kind="district" idBase={base} label={data.state.name + " congressional districts"} regions={regions} viewBox={data.districtViewBox} selected={active} onSelect={setDistrict} /> :
        <GeoMap kind="county" idBase={base} label={data.state.name + " counties"} regions={data.counties.map(countyRegion)} viewBox={data.countyViewBox} selected={county} onSelect={setCounty} /> :
        <GeoMap kind="state" idBase="home-map" label="United States" {...usMap} selected={selected} onSelect={chooseState} onZoom={zoomIn} />}</div></div></>); }
const emHClasses = "font-semibold my-4";
export function MotionGroup({ label, className, children }: { label: string; className: string; children: ReactNode; }) {
  const ref = useRef<HTMLDivElement>(null); const [paused, setPaused] = useState(false);
  const away = useOffscreen(ref);
  return (<div ref={ref} className={`motion relative ${className}`} data-paused={paused || away ? "" : undefined}>
    <Button className="motion-b" type="button" onClick={() => setPaused(!paused)}><Icon name={paused ? "play" : "pause"} size="xs" />{paused ? `Play ${label}` : `Pause ${label}`}</Button> {children}</div>); }
import { heroPoster, heroPosterSet } from "@/lib/client";
export function HeroFilm({ targetId }: { targetId: string; }) {
  const { videoRef, load, playing, setPlaying, toggle } = useFilm(targetId);
  const [ready, setReady] = useState(false);
  return (<> <div className="hero-film absolute inset-0 -z-10" data-ready={load && ready || undefined} aria-hidden="true"><img className="hero-poster absolute w-full h-full object-cover" src={heroPoster} srcSet={heroPosterSet} sizes="100vw" width={1600} height={900} decoding="async" alt="" fetchPriority="high" />
    {load ? (<video ref={videoRef} className="absolute w-full h-full object-cover" autoPlay onCanPlay={() => setReady(true)} onLoadStart={() => setReady(false)} muted loop playsInline preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
      <source src={withBasePath("/video/vote-hero.webm")} type="video/webm" /> <source src={withBasePath("/video/vote-hero.mp4")} type="video/mp4" /> </video>) : null} <div className="absolute inset-0 bg-bg/75" /> </div>
    {load && <Button className="absolute bottom-4 left-4" type="button" onClick={toggle}> <Icon name={playing ? "pause" : "play"} size="sm" />{playing ? "Pause film" : "Play film"}</Button>} </>); }
