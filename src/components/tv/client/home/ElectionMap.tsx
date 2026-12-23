"use client";
import { countyRegion } from "@/components/GeoExplorer"; import { GeoMap } from "@/components/GeoMap"; import { ZoomMap,useZoom } from "@/components/map/ZoomMap";
import { GuidePanel } from "@/components/map/GuidePanel";
import {districtRegion,zipSelection} from "@/lib/hooks";
import type {ZipLookupPayload} from "@/lib/client-core";
import {ZipFinder} from "../ZipFinder";
import { type StateRow as GeoState } from "@/components/tv/client/StatesMap";
import { type GeoRegion } from "@/lib/region"; import { heroPoster, heroPosterSet, heroWebm, heroMp4 } from "@/lib/client"; import type { ElectionMapData } from "@/lib/view";
import { useRef, useState, useEffect, useId, useCallback, type ReactNode } from "react";

import { type Level, useFilm, useOffscreen } from "@/lib/hooks";
export { zipSelection } from "@/lib/hooks";
export function ElectionMap({ data, states, usMap, races }: { races?:React.ComponentProps<typeof ZipFinder>["races"]; data: ElectionMapData; states: GeoState[]; usMap: { regions: GeoRegion[]; viewBox: string; }; }) {
  const base=useId()
  const panelId=base+"-panel"
  const model=useZoom("home-map",states,usMap,data.state.code)
  const {code,phase,district:active,pick:setDistrict,zoom}=model
  const [level,chooseLevel]=useState<Level>("federal")
  const [fed,setFed]=useState<"house"|"senate">("house")
  const [county,setCounty]=useState(data.counties.find(row=>row.name==="Marshall")?.fips ?? data.counties[0]?.fips ?? "")
  const local=code===data.state.code
  const regions=data.districts.map(row=>({...districtRegion(data.state.code,row.code,row),featured:!!row.people.length}))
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
  const pickCounty = (id: string) => { setCounty(id); chooseLevel("local") }
  const panel=<GuidePanel data={data} base={base} panelId={panelId} regions={regions} active={active} onDistrict={setDistrict} level={level} onLevel={chooseLevel} fed={fed} onFed={setFed} county={county} onCounty={setCounty} />
  return <>
    {races && <ZipFinder cycle={data.state.cycle} races={races} onMatch={match}/>}
    <ZoomMap model={model} local={local} panel={panel}>
      <GeoMap {...model.base}/>
      {local && (active || phase==="state") && (level==="federal" && fed==="house" ?
        <GeoMap kind="district" idBase={base} label={data.state.name+" congressional districts"} regions={regions}
          viewBox={data.districtViewBox} selected={active} onSelect={setDistrict}/> :
        <GeoMap kind="county" idBase={base} label={data.state.name+" counties"} regions={data.counties.map(countyRegion)}
          viewBox={data.countyViewBox} selected={county} onSelect={pickCounty}/>)}
    </ZoomMap>
  </>
}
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
      <source src={heroWebm} type="video/webm" />
      <source src={heroMp4} type="video/mp4" />
    </video>}
  </div>;
}
