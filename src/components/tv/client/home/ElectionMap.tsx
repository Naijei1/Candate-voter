"use client";
import { countyRegion } from "@/components/GeoExplorer"; import { GeoMap } from "@/components/GeoMap"; import { ZoomMap,useZoom } from "@/components/map/ZoomMap";
import {districtRegion,zipSelection} from "@/lib/hooks";
import type {ZipLookupPayload} from "@/lib/client-core";
import {ZipFinder} from "../ZipFinder";
import { type StateRow as GeoState } from "@/components/tv/client/StatesMap";
import { ExtLink } from "@/components/tv/ExtLink"; import { Portrait, Chip, NavigationLink as Link, Select, TextLink, Tabs as UiTabs } from "@/components/ui";
import { type GeoRegion } from "@/lib/region"; import { mapLevels, countySlug, withBasePath, heroPoster, heroPosterSet } from "@/lib/client"; import type { HomePerson, MapOfficer, ElectionMapData } from "@/lib/view";
import { useRef, useState, useEffect, useId, useCallback, type ReactNode } from "react";

import { type Level, useFilm, useOffscreen } from "@/lib/hooks";
function People({ rows, columns }: { rows: readonly (HomePerson | MapOfficer)[]; columns?: boolean }) {
  return <ul className={columns ? "grid gap-3 sm:grid-cols-2" : "grid gap-2"} role="list">{rows.map(person => <Person key={person.id} person={person} />)}</ul>;
}
function Person({ person }: { person: HomePerson | MapOfficer }) {
  const info = <>{person.photo && <Portrait className="portrait w-10 h-10 rounded-ui" src={person.photo} alt="" width={40} />}
    <span>{"office" in person && <span className="muted block">{person.office}</span>}<b>{person.name}</b>
      <span className={`pt font-semibold ${person.party}`}>{person.partyTag}</span></span>{"won" in person && person.won && <span className="won">Won</span>}</>;
  return <li className="flex items-center gap-3 p-3">{"href" in person ? <Link data-block className="flex items-center gap-3" href={person.href}>{info}</Link> : info}</li>;
}
export { zipSelection } from "@/lib/hooks";
export function ElectionMap({ data, states, usMap, races }: { races?:React.ComponentProps<typeof ZipFinder>["races"]; data: ElectionMapData; states: GeoState[]; usMap: { regions: GeoRegion[]; viewBox: string; }; }) {
  const base=useId()
  const panelId=base+"-panel"
  const model=useZoom("home-map",states,usMap,data.state.code)
  const {code,phase,district:active,pick:setDistrict,zoom}=model
  const [level,chooseLevel]=useState<Level>("federal")
  const [fed,setFed]=useState<"house"|"senate">("house")
  const [county,setCounty]=useState(data.counties.find(row=>row.name==="Marshall")?.fips ?? data.counties[0]?.fips ?? "")
  const pickedCounty=data.counties.find(row=>row.fips===county)
  const local=code===data.state.code
  const regions=data.districts.map(row=>({...districtRegion(data.state.code,row.code,row),featured:!!row.people.length}))
  const picked=data.districts.find(row=>row.code===active?.slice(3))
  const match=useCallback((postal:string,district:string|null)=>{
    chooseLevel("federal")
    setFed("house")
    zoom(postal,district,{ focusPanel: false })
  },[zoom])
  useEffect(()=>{
    function receive(event:Event){
      const {postal,district}=zipSelection((event as CustomEvent<ZipLookupPayload>).detail)
      if(postal) match(postal,district)
    }
    window.addEventListener("vote:zip",receive)
    return ()=>window.removeEventListener("vote:zip",receive)
  },[match])
  useEffect(()=>{
    if(!local){chooseLevel("federal");setFed("house")}
  },[local])
  const panel=<>
    <UiTabs idBase={base} label="Level of government" tabs={mapLevels} value={level} onChange={id=>chooseLevel(id as Level)} panelId={panelId}/>
    <div key={level+fed} className="pane-in space-y-4" id={panelId} role="tabpanel" aria-labelledby={base+"-tab-"+level} aria-live="polite">
      {level !== "local" && (level === "officers" || fed === "senate") && <Select label="County" value={county} onChange={setCounty} options={data.counties.map(row => ({ value: row.fips, label: row.name }))} />}
        {level === "federal" ? (<>
          <div className="flex flex-wrap gap-3 mb-4" role="group" aria-label="Federal races"><Chip active={fed === "house"} onClick={() => setFed("house")}>House districts</Chip><Chip active={fed === "senate"} onClick={() => setFed("senate")}>Senate race</Chip></div>
          {fed === "house" && !picked ? <Select label="U.S. House district" value="" onChange={setDistrict} options={[{ value: "", label: "Choose a district" }, ...regions.map(row => ({ value: row.id, label: row.label }))]} /> : null}
          {fed === "house" && picked ? (<><Select label="U.S. House district" value={active ?? ""} onChange={setDistrict} options={[...(active ? [] : [{ value: "", label: "Choose a district" }]), ...regions.map(row => ({ value: row.id, label: row.label }))]} /><h3 className={emHClasses}><TextLink href={picked.raceId ? `/races/${picked.raceId}` : data.state.href}>{picked.title}</TextLink></h3><People rows={picked.people} /></>) : null}
          {fed === "senate" && data.senate ? (<> <h3 className={emHClasses}><TextLink href={`/races/${data.senate.raceId}`}>{data.senate.title}, {data.state.cycle}</TextLink></h3>
            {data.senate.subtitle ? <p className="muted mb-4">{data.senate.subtitle}</p> : null}
            <People rows={data.senate.people} /> <h3 className="font-semibold my-4 sm">Senators now</h3>
            <People rows={data.senators} /> </>) : null} </>) : null} {level === "officers" ? (<>
              <h3 className={emHClasses}>Statewide officers</h3> <p className="muted mb-4">Next election: November 2027. Candidate filings for 2027 are not in our records yet.</p>
              <People rows={data.officers} columns />
              <p className="flex flex-wrap gap-3"><TextLink href="/officeholders">Who holds office now</TextLink></p> </>) : null} {level === "local" && pickedCounty ? (<>
                <div className="field"><Select label="County" id={`${base}-county`} value={county} onChange={(value) => setCounty(value)} options={[...data.counties.map((row) => ({ value: row.fips, label: row.name }))]} /></div>
                <h3 className={emHClasses}>{pickedCounty.name} County</h3>
                <p className="muted mb-4">Votes for U.S. Senate and {pickedCounty.districts.length > 1 ? `U.S. House Districts ${pickedCounty.districts.join(" and ")}` : `U.S. House District ${pickedCounty.districts[0]}`}.</p>
                <p>Local candidates, such as school board, jailer, clerk and mayor, are not in our records yet.</p> <p className="flex flex-wrap gap-3">
                  <TextLink href={`/local/${countySlug(pickedCounty.name)}`}>{pickedCounty.name} County’s local offices</TextLink>
                  <TextLink href={`/ballot?county=${encodeURIComponent(pickedCounty.name)}`}>See {pickedCounty.name} County’s federal races</TextLink>
                  {pickedCounty.clerkUrl ? (<ExtLink href={pickedCounty.clerkUrl} icon>County clerk</ExtLink>) : null}</p> </>) : null}

    </div>
  </>
  return <>
    {races && <ZipFinder cycle={data.state.cycle} races={races} onMatch={match}/>}
    <ZoomMap model={model} local={local} panel={panel}>
      <GeoMap {...model.base}/>
      {local && (active || phase==="state") && (level==="federal" && fed==="house" ?
        <GeoMap kind="district" idBase={base} label={data.state.name+" congressional districts"} regions={regions}
          viewBox={data.districtViewBox} selected={active} onSelect={setDistrict}/> :
        <GeoMap kind="county" idBase={base} label={data.state.name+" counties"} regions={data.counties.map(countyRegion)}
          viewBox={data.countyViewBox} selected={county} onSelect={setCounty}/>)}
    </ZoomMap>
  </>
}
const emHClasses = "font-semibold my-4";
export function MotionGroup({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const away = useOffscreen(ref);
  return <div ref={ref} className={`motion relative ${className}`} data-paused={away ? "" : undefined}>{children}</div>;
}

export function HeroFilm({ targetId }: { targetId: string }) {
  const { videoRef, load } = useFilm(targetId);
  const [ready, setReady] = useState(false);
  return <div className="hero-film" data-ready={(load && ready) || undefined} aria-hidden="true">
    <img className="hero-poster" src={heroPoster} srcSet={heroPosterSet} sizes="100vw" width={1600} height={900} decoding="async" alt="" fetchPriority="high" />
    {load && <video ref={videoRef} onCanPlay={() => setReady(true)} onLoadStart={() => setReady(false)} muted loop playsInline preload="none" disablePictureInPicture disableRemotePlayback>
      <source src={withBasePath("/video/vote-hero.webm")} type="video/webm" />
      <source src={withBasePath("/video/vote-hero.mp4")} type="video/mp4" />
    </video>}
  </div>;
}
