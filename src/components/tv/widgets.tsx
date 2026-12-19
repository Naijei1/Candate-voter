"use client";
import { countyRegion } from "@/components/GeoExplorer";
import { GeoMap } from "@/components/GeoMap";
import { usePlace } from "@/components/tv/client/Follow";
import { Button, Chip, Select, TextLink, Tabs as UiTabs, CorrectionForm, Icon, Sheet } from "@/components/ui";
import { placeHref, placeName, districtText, useCounty, type GuideCounty, openReport, type ReportTarget, useSummary } from "@/lib/hooks";
import { useEffect, useState, type ReactNode, useRef } from "react";
import { useSearchParams, usePathname } from "next/navigation";
import { AskChat } from "@/components/chat";
import { DEFAULT_STATE, stateFromParam, stateName } from "@/lib/client";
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
export function ReportButton({ candidateId, className, children }: { candidateId?: string; className?: string; children?: React.ReactNode; }) { return (<Button variant="ghost" size="sm" className={className} type="button" onClick={() => openReport({ candidateId })}>{children ?? (<><Icon name="flag" size="sm" />Report an error</>)}</Button>); }
export function ReportDialog() {
  const [target, setTarget] = useState<ReportTarget>();
  useEffect(() => {
    const show = (event: Event) => setTarget({ ...(event as CustomEvent<ReportTarget>).detail, page: location.pathname });
    window.addEventListener("tv:report", show);
    return () => window.removeEventListener("tv:report", show); }, []);
  return <Sheet title="Report an error" open={!!target} onClose={() => setTarget(undefined)}><CorrectionForm candidateId={target?.candidateId} source={target?.page ?? null} /></Sheet>; }
export function More({ short, rest, context, className = "mo" }: { short: string; rest: string; context: string; className?: string }) { const [open, setOpen] = useState(false); return (<span className={className}>
      <span>{short}</span> <span hidden={!open}>{rest}</span>{" "}
      <Button size="sm" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}><span>{open ? "Less" : "More"}</span><span className="sr"> of {context}</span></Button></span>); }
export function RaceReport({ raceId, compareHref }: { raceId: string; compareHref: string | null }) { const summary = useSummary(raceId); return (<div aria-live="polite" aria-busy={summary === undefined}>
      {summary === undefined ? (<p className="flex items-center gap-2 mt-6 muted"> <span className="w-4 h-4 rounded-ui" aria-hidden="true" /> Checking the records…
        </p>) : summary === null ? (<p className="muted">No checked agree-or-differ points for this race yet. The issue rows above show what each candidate said.{compareHref ? (<>{" "}<TextLink href={compareHref}>Read the full statements</TextLink></>) : null}</p>) : (<>
          <div className="grid gap-4"> {(["agree", "differ"] as const).map(kind => (<div key={kind}>
                <h3><span className={`inline-flex items-center min-h-6 p-3 font-semibold ${kind}`}>{kind === "agree" ? "Agree on" : "Differ on"}</span></h3>
                {summary[kind].length ? (<ul role="list">{summary[kind].slice(0, 3).map(claim => <li key={claim.text}>{claim.text}</li>)}</ul>) : (<p className="muted">No checked point of {kind === "agree" ? "agreement" : "difference"}.</p>)}</div>))}
          </div> <p className="mt-3 muted">Written by the AI comparison and checked against each cited record.</p> </>)}</div>); }
export function AskStateName() {
  return stateName(stateFromParam(useSearchParams()?.get("state")) ?? DEFAULT_STATE);
}

export function AskEntry({ prompts }: { prompts: Record<string, string[]> }) {
  const params = useSearchParams();
  const state = stateFromParam(params?.get("state"));
  const question = params?.get("q")?.trim().slice(0, 300) ?? "";
  return <AskChat question={question} prompts={prompts[state ?? DEFAULT_STATE] ?? prompts[DEFAULT_STATE] ?? []} state={state ?? undefined} />;
}
export function NavigationProgress() {
  const bar = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    let timer: number;
    function finish() {
      window.clearTimeout(timer);
      if (!element || element.dataset.state === "idle") return;
      element.dataset.state = "done";
      timer = window.setTimeout(() => { element.dataset.state = "idle"; }, 450);
    }
    function start(event: MouseEvent) {
      if (!element || event.button !== 0 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      if (link.origin !== location.origin || link.pathname + link.search === location.pathname + location.search) return;
      window.clearTimeout(timer);
      element.dataset.state = "loading";
      timer = window.setTimeout(finish, 10000);
    }
    finish();
    document.addEventListener("click", start, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("click", start, true);
    };
  }, [pathname, search]);

  return <div ref={bar} className="route-progress" data-state="idle" aria-hidden="true" />;
}
