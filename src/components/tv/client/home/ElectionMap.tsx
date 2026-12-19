"use client";
import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink"; import { Button, Chip, Select, Tabs as UiTabs } from "@/components/ui"; import { countySlug, withBasePath } from "@/lib/site";
import { useId, useState, type ReactNode, useEffect, useRef } from "react"; import { type ElectionMapData, HomePerson, MapDistrict, MapOfficer } from "@/lib/view";
import { GeoMap } from "@/components/GeoMap";
import { countyRegion, districtRegion } from "@/components/GeoExplorer";
import { normalizeRegionId, type GeoRegion } from "@/lib/region";
import type { ZipLookupPayload } from "@/lib/model";
import type { StateRow as GeoState } from "../Maps"; import { ExtLink } from "@/components/tv/ExtLink"; import { Icon } from "@/components/ui/Icon";
import { FederalMap } from "@/components/tv/client/home/FederalMap"; import { shouldPlayFilm } from "@/lib/model";

type Level = "federal" | "officers" | "local";
const LEVELS: Array<{ id: Level; label: string; }> = [{ id: "federal", label: "Federal" }, { id: "officers", label: "State Officers" }, { id: "local", label: "Local" },];
function Person({ person }: { person: HomePerson; }) {
  return (<li> <Link className={`flex items-center gap-3 p-3 rounded-card no-underline min-h-14 ${person.party}`} href={person.href}>
    <span className={emPhClasses}>{person.photo ? <img src={person.photo} alt="" loading="lazy" width={40} height={40} /> : <Icon name="user" size="sm" />}</span>
    <span className="flex flex-col min-w-0"><b>{person.name}</b><span className={`pt font-semibold ${person.party}`}>{person.partyTag}</span></span>
    {person.won ? <span className="won">Won</span> : null}</Link></li>);
}
function Officer({ row }: { row: MapOfficer; }) {
  return (<li className={`flex items-center gap-3 p-3 rounded-card no-underline min-h-14 ${row.party}`}>
    <span className={emPhClasses}>{row.photo ? <img src={row.photo} alt="" loading="lazy" width={40} height={40} /> : <Icon name="user" size="sm" />}</span>
    <span className="flex flex-col min-w-0"><span className="muted">{row.office}</span><b>{row.name}</b><span className={`pt font-semibold ${row.party}`}>{row.partyTag}</span></span></li>);
}
export function zipSelection(payload: Pick<ZipLookupPayload, "state" | "districts">) {
  const postal = normalizeRegionId("state", payload.state);
  const district = postal && normalizeRegionId("district", payload.districts[0]?.district, postal);
  return { postal, district };
}
export function ElectionMap({ data, states, usMap }: { data: ElectionMapData; states: GeoState[]; usMap: { regions: GeoRegion[]; viewBox: string; }; }) {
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
  const summary = states.find((row) => row.code === selected) ?? null; const picked: MapDistrict | undefined = data.districts.find((row) => row.code === active?.slice(3));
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
  const overview = zoomed && fromZip && (
    <div className="max-w-sm mx-auto">
      <GeoMap kind="state" idBase="home-map" label="United States" {...usMap} selected={selected}
        onSelect={code => { chooseState(code); setZoomed(false); }} onZoom={zoomIn} />
    </div>
  );
  if (zoomed && state && !state.covered) return <>{overview}<FederalMap key={selected + district} initial={district} state={state} back={back} /></>; const panelId = `${base}-panel`; return (<>{overview}<div className={`grid gap-6 mt-8 lg:grid-cols-2 items-center${zoomed ? " zoomed" : ""}`}>
    <div> <UiTabs idBase={base} label="Level of government" tabs={[...LEVELS]} value={level} onChange={id => chooseLevel(id as Level)} panelId={zoomed ? panelId : undefined} />
      {!zoomed ? (<div className="map-panel mt-5 p-5" aria-live="polite"> <p className="font-semibold muted">{summary && !summary.covered ? "Federal records" : "Full ballot guide"}</p>
        <h3 className="font-semibold my-4">{summary?.name ?? data.state.name}</h3> {!summary || summary.covered ? (<>
          <p className="muted mb-4">{data.state.houseDistricts} U.S. House districts · 1 Senate race · {data.state.counties} counties</p>
          <Button variant="primary" size="sm" type="button" onClick={() => zoomIn(data.state.code)}>Zoom into {data.state.name}<Icon name="arrow" size="sm" /></Button>
        </>) : (<><p className="muted mb-4">{summary.houseDistricts} U.S. House {summary.houseDistricts === 1 ? "district" : "districts"}</p><Button variant="primary" onClick={() => zoomIn(summary.code)}>Zoom into {summary.name}</Button><Button variant="ghost" size="sm" href={summary.href}>Open {summary.name}</Button></>)}
      </div>) : (<div className="mt-5 card space-y-4" id={panelId} role="tabpanel" aria-labelledby={`${base}-tab-${level}`} aria-live="polite"> {level !== "local" && (level === "officers" || fed === "senate") && <Select label="County" value={county} onChange={setCounty} options={data.counties.map(row => ({ value: row.fips, label: row.name }))} />}
        {level === "federal" ? (<>
          <div className="flex flex-wrap gap-3 mb-4" role="group" aria-label="Federal races"><Chip active={fed === "house"} onClick={() => setFed("house")}>House districts</Chip><Chip active={fed === "senate"} onClick={() => setFed("senate")}>Senate race</Chip></div>
          {fed === "house" && picked ? (<><Select label="U.S. House district" value={active} onChange={setDistrict} options={regions.map(row => ({ value: row.id, label: row.label }))} /><h3 className={emHClasses}><TextLink href={picked.raceId ? `/races/${picked.raceId}` : data.state.href}>{picked.title}</TextLink></h3><ul className="grid gap-2" role="list">{picked.people.map((person) => (<Person key={person.id} person={person} />))}</ul></>) : null}
          {fed === "senate" && data.senate ? (<> <h3 className={emHClasses}><TextLink href={`/races/${data.senate.raceId}`}>{data.senate.title}, {data.state.cycle}</TextLink></h3>
            {data.senate.subtitle ? <p className="muted mb-4">{data.senate.subtitle}</p> : null}
            <ul className="grid gap-2" role="list">{data.senate.people.map((person) => (<Person key={person.id} person={person} />))}</ul> <h3 className="font-semibold my-4 sm">Senators now</h3>
            <ul className="grid gap-2" role="list">{data.senators.map((row) => (<Officer key={row.id} row={row} />))}</ul> </>) : null} </>) : null} {level === "officers" ? (<>
              <h3 className={emHClasses}>Statewide officers</h3> <p className="muted mb-4">Next election: November 2027. Candidate filings for 2027 are not in our records yet.</p>
              <ul className="grid gap-3 sm:grid-cols-2" role="list">{data.officers.map((row) => (<Officer key={row.id} row={row} />))}</ul>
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
        <GeoMap kind="state" idBase="home-map" label="United States" {...usMap} selected={selected} onSelect={chooseState} onZoom={zoomIn} />}
    </div></div></>);
}
const emPhClasses = "portrait grid place-items-center w-10 h-10 rounded-ui overflow-hidden flex-none muted";
const emHClasses = "font-semibold my-4";
export function MotionGroup({ label, className, children }: { label: string; className: string; children: ReactNode; }) {
  const ref = useRef<HTMLDivElement>(null); const [paused, setPaused] = useState(false);
  const [away, setAway] = useState(false); useEffect(() => {
    const node = ref.current; if (!node) return; let onScreen = true; const sync = () => setAway(document.hidden || !onScreen);
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => ((onScreen = Boolean(entry?.isIntersecting)), sync())) : null; observer?.observe(node);
    document.addEventListener("visibilitychange", sync); return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, []);
  return (<div ref={ref} className={`motion relative ${className}`} data-paused={paused || away ? "" : undefined}>
    <Button className="motion-b" type="button" onClick={() => setPaused(!paused)}><Icon name={paused ? "play" : "pause"} size="xs" />{paused ? `Play ${label}` : `Pause ${label}`}</Button> {children}</div>);
}
const MP4 = "/video/vote-hero.mp4";
const WEBM = "/video/vote-hero.webm";
const POSTER = "/video/vote-hero.jpg";
function prefersReducedMotion(): boolean { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
function saveData(): boolean { const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; }; }).connection; return Boolean(connection?.saveData) || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g"; }
export function HeroFilm({ targetId }: { targetId: string; }) {
  const videoRef = useRef<HTMLVideoElement>(null); const [load, setLoad] = useState(false); const [wanted, setWanted] = useState(false);
  const [playing, setPlaying] = useState(false); const wantedRef = useRef(false); wantedRef.current = wanted; useEffect(() => {
    const auto = !prefersReducedMotion() && !saveData(); if (!auto) return;
    const start = () => { setLoad(true); setWanted(true); }; const idle = window.requestIdleCallback?.bind(window); if (idle) { const id = idle(start, { timeout: 1200 }); return () => window.cancelIdleCallback(id); }
    const timer = window.setTimeout(start, 300); return () => window.clearTimeout(timer);
  }, []); useEffect(() => {
    const video = videoRef.current; const stage = document.getElementById(targetId);
    if (!video || !stage) return; video.muted = true; let onScreen = true;
    const sync = () => { if (wantedRef.current && shouldPlayFilm({ tabHidden: document.hidden, heroOnScreen: onScreen })) void video.play().catch(() => setPlaying(false)); else video.pause(); };
    const observer = new IntersectionObserver(([entry]) => { onScreen = Boolean(entry?.isIntersecting); sync(); }, { threshold: 0.2 },); observer.observe(stage); document.addEventListener("visibilitychange", sync);
    sync(); return () => { observer.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [load, wanted, targetId]); return (<> <div className="absolute inset-0 -z-10" aria-hidden="true">
    <img className="absolute w-full h-full object-cover" src={withBasePath(POSTER)} alt="" fetchPriority="high" />
    {load ? (<video ref={videoRef} className="absolute w-full h-full object-cover" poster={withBasePath(POSTER)} muted loop playsInline preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
      <source src={withBasePath(WEBM)} type="video/webm" /> <source src={withBasePath(MP4)} type="video/mp4" /> </video>) : null} <div className="absolute inset-0 bg-bg/75" /> </div>
    <Button className="absolute bottom-4 left-4" type="button" onClick={() => { setLoad(true); setWanted(!playing); if (playing) videoRef.current?.pause(); }}> <Icon name={playing ? "pause" : "play"} size="sm" />
      {playing ? "Pause film" : "Play film"}</Button> </>);
}
