"use client";
import { TextLink, DocumentLink, NavigationLink as Link } from "@/components/ui/TextLink";
import { Button, Chip, Select, Tabs as UiTabs } from "@/components/ui";
import { countySlug } from "@/lib/local/slug";
import { useId, useState, type ReactNode, useEffect, useRef } from "react";
import { type ElectionMapData, HomePerson, MapDistrict, MapOfficer } from "@/lib/tv/view";
import { type GeoState } from "@/components/tv/UsGeoMap";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { FederalMap } from "@/components/tv/client/home/FederalMap";
import { UsGeoMapControls } from "@/components/tv/client/UsGeoMapControls";
import { shouldPlayFilm } from "@/lib/site/states";
import { withBasePath } from "@/lib/base-path";

type Level = "federal" | "officers" | "local";

const LEVELS: Array<{ id: Level; label: string; }> = [ { id: "federal", label: "Federal" }, { id: "officers", label: "State Officers" }, { id: "local", label: "Local" }, ];

function Person({ person }: { person: HomePerson; }) {
  return (<li>
      <Link className={`em-p flex items-center gap-3 [padding:8px_10px] rounded-card no-underline text-(--text) min-h-[56px] ${person.party}`} href={person.href}>
        <span className={emPhClasses}>{person.photo ? <img src={person.photo} alt="" loading="lazy" width={40} height={40} /> : <Icon name="user" size="sm" />}</span>
        <span className="em-pn flex flex-col min-w-0 text-[16px]"><b>{person.name}</b><span className={`pt font-semibold ${person.party}`}>{person.partyTag}</span></span>
        {person.won ? <span className="won-h inline-flex items-center ml-2 px-2 py-0.5 font-semibold text-(--text) [border:1px_solid_var(--text-muted)]">Won</span> : null}</Link></li>);
}

function Officer({ row }: { row: MapOfficer; }) {
  return (<li className={`em-o flex items-center gap-3 [padding:8px_10px] rounded-card no-underline text-(--text) min-h-[56px] ${row.party}`}>
      <span className={emPhClasses}>{row.photo ? <img src={row.photo} alt="" loading="lazy" width={40} height={40} /> : <Icon name="user" size="sm" />}</span>
      <span className="em-pn flex flex-col min-w-0 text-[16px]"><span className="text-[14px] text-(--text-subtle)">{row.office}</span><b>{row.name}</b><span className={`pt font-semibold ${row.party}`}>{row.partyTag}</span></span></li>);
}

function DistrictMap({ data, active, onPick }: { data: ElectionMapData; active: string; onPick: (code: string) => void; }) {
  return (<svg className="em-svg w-full h-[auto] block [overflow:visible]" viewBox={data.districtViewBox} role="group" aria-label={`${data.state.name}’s ${data.districts.length} congressional districts`}>
      {data.districts.map((district) => (<DocumentLink key={district.code} href={district.raceId ? `/races/${district.raceId}` : "#"} aria-label={`District ${district.number}${district.people.length ? `, ${district.people.length} candidates` : ""}`} aria-current={active === district.code ? "true" : undefined} onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            onPick(district.code);
          }}>
          <path className={`em-d ${district.fill ?? "none"}${active === district.code ? " on" : ""}`} d={district.d} fillRule="evenodd" /></DocumentLink>))}
      <g aria-hidden="true">{data.districts.map((district) => (<text key={district.code} className={`em-l${district.small ? " sm" : ""}`} x={district.labelX} y={district.labelY}>{district.number || "AL"}</text>))}</g></svg>);
}

function Legend({ items }: { items: Array<[string, string]>; }) {
  return (<p className="em-key [&_span]:inline-flex [&_span]:items-center [&_span]:[gap:8px] flex flex-wrap [gap:6px_20px] mt-[14px] text-(--text-muted) text-[16px]">
      {items.map(([cls, label]) => (<span key={label}><i className={`sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px] ${cls}`} />{label}</span>))}</p>);
}

function aspect(viewBox: string): number | undefined { const [, , width, height] = viewBox.split(" ").map(Number); return width && height ? height / width : undefined; }

export function ElectionMap({ data, states, usMap }: { data: ElectionMapData; states: GeoState[]; usMap: ReactNode; }) {
  const base = useId().replace(/:/g, "");
  const [zoomed, setZoomed] = useState(false);
  const [selected, setSelected] = useState<string>(data.state.code);
  const [returning, setReturning] = useState(false);
  const [level, setLevel] = useState<Level>("federal");
  const [fed, setFed] = useState<"house" | "senate">("house");
  const [district, setDistrict] = useState(data.districts[0]?.code ?? "");
  const [county, setCounty] = useState(data.counties.find((row) => row.name === "Marshall")?.fips ?? data.counties[0]?.fips ?? "");
  const [hover, setHover] = useState<string>(data.state.code);
  const hovered = states.find((row) => row.code === hover) ?? null;
  const picked: MapDistrict | undefined = data.districts.find((row) => row.code === district);
  const pickedCounty = data.counties.find((row) => row.fips === county);

  const zoomIn = (code: string) => {
    setSelected(code);
    setLevel("federal");
    setReturning(false);
    setZoomed(true);
    window.requestAnimationFrame(() => document.getElementById(base + "-tab-federal")?.focus());
  };

  const chooseLevel = (next: Level) => {
    setSelected(data.state.code);
    setLevel(next);
    setReturning(false);
    setZoomed(true);
  };

  const back = () => {
    setReturning(true);
    setZoomed(false);
    setHover(selected);
  };
  const state = states.find((row) => row.code === selected);
  if (zoomed && state && !state.covered) return <FederalMap state={state} back={back} />;

  const panelId = `${base}-panel`;

  return (<div className={`em grid grid-cols-[minmax(280px,_380px)_minmax(0,_1fr)] gap-[40px] [align-items:start]${zoomed ? " zoomed" : ""}`}>
      <div className="em-side">
        <UiTabs idBase={base} label="Level of government" tabs={[...LEVELS]} value={level} onChange={id => chooseLevel(id as Level)} panelId={zoomed ? panelId : undefined} />

        {!zoomed ? (<div className="em-card mt-[20px] p-[22px] rounded-card [background:linear-gradient(180deg,_var(--surface-2),_var(--surface))] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)]" aria-live="polite">
            <p className="[font:700_14px/1_var(--sans)] tracking-[0] text-(--text-subtle)">{hovered && !hovered.covered ? "Federal records" : "Full ballot guide"}</p>
            <p className="[font:700_28px/1.15_var(--serif)] text-(--text) [margin:8px_0_6px]">{hovered?.name ?? data.state.name}</p>
            {!hovered || hovered.covered ? (<>
                <p className="text-(--text-muted) text-[16px] mb-[14px]">{data.state.houseDistricts} U.S. House districts · 1 Senate race · {data.state.counties} counties</p>
                <Button variant="primary" size="sm" type="button" onClick={() => zoomIn(data.state.code)}>Zoom into {data.state.name}<Icon name="arrow" size="sm" /></Button>
              </>) : (<><p className="text-(--text-muted) text-[16px] mb-[14px]">{hovered.houseDistricts} U.S. House {hovered.houseDistricts === 1 ? "district" : "districts"}</p><Button variant="ghost" size="sm" href={hovered.href}>Open {hovered.name}</Button></>)}
          </div>) : (<div className="em-list mt-[20px] p-[22px] rounded-card [background:linear-gradient(180deg,_var(--surface-2),_var(--surface))] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)]" id={panelId} role="tabpanel" aria-labelledby={`${base}-tab-${level}`} aria-live="polite">
            {level === "federal" ? (<>
                <div className="flex flex-wrap gap-3 mb-4" role="group" aria-label="Federal races"><Chip active={fed === "house"} onClick={() => setFed("house")}>House districts</Chip><Chip active={fed === "senate"} onClick={() => setFed("senate")}>Senate race</Chip></div>
                {fed === "house" && picked ? (<><h3 className={emHClasses}><TextLink href={picked.raceId ? `/races/${picked.raceId}` : data.state.href}>{picked.title}</TextLink></h3><ul className="em-ps grid gap-[6px]" role="list">{picked.people.map((person) => (<Person key={person.id} person={person} />))}</ul></>) : null}
                {fed === "senate" && data.senate ? (<>
                    <h3 className={emHClasses}><TextLink href={`/races/${data.senate.raceId}`}>{data.senate.title}, {data.state.cycle}</TextLink></h3>
                    {data.senate.subtitle ? <p className="text-(--text-muted) text-[16px] mb-[14px]">{data.senate.subtitle}</p> : null}
                    <ul className="em-ps grid gap-[6px]" role="list">{data.senate.people.map((person) => (<Person key={person.id} person={person} />))}</ul>
                    <h3 className="em-h [font:700_22px/1.2_var(--serif)] [margin:0_0_10px] sm">Senators now</h3>
                    <ul className="em-ps grid gap-[6px]" role="list">{data.senators.map((row) => (<Officer key={row.id} row={row} />))}</ul>
                  </>) : null}
              </>) : null}
            {level === "officers" ? (<>
                <h3 className={emHClasses}>Statewide officers</h3>
                <p className="text-(--text-muted) text-[16px] mb-[14px]">Next election: November 2027. Candidate filings for 2027 are not in our records yet.</p>
                <ul className="em-ps grid gap-[6px] two grid-cols-[1fr_1fr] gap-[48px] [align-items:start]" role="list">{data.officers.map((row) => (<Officer key={row.id} row={row} />))}</ul>
                <p className="em-more flex flex-wrap [gap:4px_18px]"><TextLink href="/officeholders">Who holds office now</TextLink></p>
              </>) : null}
            {level === "local" && pickedCounty ? (<>
                <div className="field"><Select label="County" id={`${base}-county`} value={county} onChange={(value) => setCounty(value)} options={[...data.counties.map((row) => ({ value: row.fips, label: row.name }))]} /></div>
                <h3 className={emHClasses}>{pickedCounty.name} County</h3>
                <p className="text-(--text-muted) text-[16px] mb-[14px]">Votes for U.S. Senate and {pickedCounty.districts.length > 1 ? `U.S. House Districts ${pickedCounty.districts.join(" and ")}` : `U.S. House District ${pickedCounty.districts[0]}`}.</p>
                <p className="em-soon">Local candidates, such as school board, jailer, clerk and mayor, are not in our records yet.</p>
                <p className="em-more flex flex-wrap [gap:4px_18px]">
                  <TextLink href={`/local/${countySlug(pickedCounty.name)}`}>{pickedCounty.name} County’s local offices</TextLink>
                  <TextLink href={`/ballot?county=${encodeURIComponent(pickedCounty.name)}`}>See {pickedCounty.name} County’s federal races</TextLink>
                  {pickedCounty.clerkUrl ? (<ExtLink href={pickedCounty.clerkUrl} icon>County clerk</ExtLink>) : null}</p>
              </>) : null}
            <Button variant="ghost" size="sm" className="mt-3 text-(--text-muted)" type="button" onClick={back} ><Icon name="left" size="sm" />Back to the U.S. map</Button>
          </div>)}
      </div>

      <div className="min-w-0">
        {!zoomed ? (<UsGeoMapControls className="em-us" onHot={(code) => setHover(code ?? data.state.code)} onZoom={zoomIn} zoomedFrom={returning ? selected : undefined} zoomAspect={aspect(data.districtViewBox)}>{usMap}</UsGeoMapControls>) : (<div className="em-zoom motion-reduce:[animation:none] [animation:em-in_.3s_ease-out]">
            {level === "federal" && fed === "house" ? (<><DistrictMap data={data} active={district} onPick={setDistrict} /><Legend items={[["rep", "Won by a Republican"], ["dem", "Won by a Democrat"]]} /></>) : null}
            {level === "federal" && fed === "senate" ? (<>
                <svg className="em-svg w-full h-[auto] block [overflow:visible]" viewBox={data.countyViewBox} role="img" aria-label={`${data.state.name}. Every county votes in the U.S. Senate race.`}>
                  {data.counties.map((row) => (<path key={row.fips} className={`em-c ${data.senate?.fill ?? "none"}`} d={row.d} />))}
                </svg>
                <Legend items={[[data.senate?.fill ?? "none", data.senate?.fill === "rep" ? "Senate seat won by a Republican" : data.senate?.fill === "dem" ? "Senate seat won by a Democrat" : "Every county votes in this race"]]} />
              </>) : null}
            {level === "officers" ? (<svg className="em-svg w-full h-[auto] block [overflow:visible]" viewBox={data.countyViewBox} role="img" aria-label={`${data.state.name}. Statewide officers serve every county.`}>{data.counties.map((row) => (<path key={row.fips} className="em-c none" d={row.d} />))}</svg>) : null}
            {level === "local" ? (<>
                <svg className="em-svg w-full h-[auto] block [overflow:visible]" viewBox={data.countyViewBox} role="img" aria-label={`Map of ${data.counties.length} counties. ${pickedCounty?.name ?? ""} County is selected. Use the County list to choose another.`}>
                  {data.counties.map((row) => (<path key={row.fips} className={`em-c none pick${row.fips === county ? " on" : ""}`} d={row.d} onClick={() => setCounty(row.fips)}><title>{`${row.name} County`}</title></path>))}
                </svg>
                <Legend items={[["none", "County"], ["on", "Selected county"]]} />
              </>) : null}
          </div>)}</div></div>);
}

const emPhClasses = "em-ph grid [place-items:center] w-[40px] h-[40px] rounded-[50%] overflow-hidden [background:var(--surface-raised)] flex-none [box-shadow:0_0_0_2px_var(--border-strong)] text-(--text-muted)";

const emHClasses = "em-h [font:700_22px/1.2_var(--serif)] [margin:0_0_10px]";

export function MotionGroup({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let onScreen = true;
    const sync = () => setAway(document.hidden || !onScreen);
    const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => ((onScreen = Boolean(entry?.isIntersecting)), sync())) : null;
    observer?.observe(node);
    document.addEventListener("visibilitychange", sync);
    return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, []);

  return (<div ref={ref} className={`motion relative ${className}`} data-paused={paused || away ? "" : undefined}>
      <Button className="motion-b" type="button" onClick={() => setPaused(!paused)}><Icon name={paused ? "play" : "pause"} size="xs" />{paused ? `Play ${label}` : `Pause ${label}`}</Button>
      {children}</div>);
}

const MP4 = "/video/vote-hero.mp4";
const WEBM = "/video/vote-hero.webm";
const POSTER = "/video/vote-hero.jpg";

function prefersReducedMotion(): boolean { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }

function saveData(): boolean { const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return Boolean(connection?.saveData) || connection?.effectiveType === "2g" || connection?.effectiveType === "slow-2g"; }

export function HeroFilm({ targetId }: { targetId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const wantedRef = useRef(false);
  wantedRef.current = wanted;

  useEffect(() => {
    const auto = !prefersReducedMotion() && !saveData();
    if (!auto) return;
    const start = () => { setLoad(true); setWanted(true); };
    const idle = window.requestIdleCallback?.bind(window);
    if (idle) { const id = idle(start, { timeout: 1200 }); return () => window.cancelIdleCallback(id); }
    const timer = window.setTimeout(start, 300);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const stage = document.getElementById(targetId);
    if (!video || !stage) return;
    video.muted = true;
    let onScreen = true;
    const sync = () => { if (wantedRef.current && shouldPlayFilm({ tabHidden: document.hidden, heroOnScreen: onScreen })) void video.play().catch(() => setPlaying(false)); else video.pause(); };
    const observer = new IntersectionObserver( ([entry]) => { onScreen = Boolean(entry?.isIntersecting); sync(); }, { threshold: 0.2 }, );
    observer.observe(stage);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [load, wanted, targetId]);

  return (<>
      <div className="hf absolute [inset:0] z-[-1]" aria-hidden="true">
        <img className="hf-poster absolute [inset:0] w-full h-full object-cover [filter:saturate(1.15)_contrast(1.06)_brightness(1.22)]" src={withBasePath(POSTER)} alt="" fetchPriority="high" />
        {load ? (<video ref={videoRef} className="hf-video absolute [inset:0] w-full h-full object-cover [filter:saturate(1.15)_contrast(1.06)_brightness(1.22)]" poster={withBasePath(POSTER)} muted loop playsInline preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
            <source src={withBasePath(WEBM)} type="video/webm" />
            <source src={withBasePath(MP4)} type="video/mp4" />
          </video>) : null}
        <div className="hf-shade [background:radial-gradient(ellipse_60%_56%_at_50%_52%,_rgb(20_23_26_/_74%),_rgb(20_23_26_/_50%)_55%,_rgb(20_23_26_/_0%)_100%),_linear-gradient(90deg,_rgb(60_90_166_/_18%),_rgb(60_90_166_/_0%)_36%,_rgb(60_90_166_/_0%)_64%,_rgb(60_90_166_/_18%)),_linear-gradient(180deg,_rgb(20_23_26_/_30%)_0%,_rgb(20_23_26_/_10%)_38%,_rgb(20_23_26_/_50%)_78%,_#14171A_100%)] absolute inset-0" />
      </div>
      <Button className="hf-toggle [@media(max-width:760px)]:[left:12px] [@media(max-width:760px)]:[bottom:12px] absolute [left:max(var(--gutter),_calc((100%_-_var(--content))_/_2))] bottom-7" type="button" onClick={() => {
          setLoad(true);
          setWanted(!playing);
          if (playing) videoRef.current?.pause();
        }}>
        <Icon name={playing ? "pause" : "play"} size="sm" />
        {playing ? "Pause film" : "Play film"}</Button>
    </>);
}
