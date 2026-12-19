"use client";
import { Section, sectionTitleClasses } from "@/components/page/Section";
import { FilterField } from "@/components/page/FilterBar";
import { Button, Input, Chip, Tabs as UiTabs } from "@/components/ui";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { readPlace, savePlace, placeHref, placeName } from "@/components/tv/client/device";
import { TextLink } from "@/components/ui/TextLink";
import { usePlace } from "@/components/tv/client/Follow";

export type GuideCounty = { fips: string; name: string; d: string; districts: number[]; clerkUrl: string | null; };

function canon(counties: GuideCounty[], value: string): GuideCounty | null { const want = value.trim().toLowerCase().replace(/\s+county$/, ""); return counties.find((county) => county.name.toLowerCase() === want) ?? null; }

function districtText(districts: number[]): string { return districts.length > 1 ? `House Districts ${districts.join(" and ")}` : `House District ${districts[0]}`; }

function setParams(county: string | null, district: number | null) {
  const url = new URL(location.href);
  url.searchParams.delete("change");
  if (county) url.searchParams.set("county", county); else url.searchParams.delete("county");
  if (district) url.searchParams.set("d", String(district)); else url.searchParams.delete("d");
  history.replaceState(history.state, "", url);
}

type View = { step: "ask"; } | { step: "split"; county: GuideCounty; } | { step: "out"; county: GuideCounty; districts: number[]; };

export function CountyGuide({ viewBox, counties, sets, stateName, quick, summary, }: { viewBox: string; counties: GuideCounty[]; sets: Record<string, ReactNode>; stateName: string; quick: readonly string[]; summary?: ReactNode; }) {
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [error, setError] = useState(false);
  const [view, setView] = useState<View>({ step: "ask" });
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLSpanElement>(null);
  const splitFirst = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const names = useMemo(() => counties.map((county) => county.name), [counties]);
  const current = canon(counties, value);

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase().replace(/\s+county$/, "");
    if (!q) return names;
    return [...names.filter((name) => name.toLowerCase().startsWith(q)), ...names.filter((name) => !name.toLowerCase().startsWith(q) && name.toLowerCase().includes(q))];
  }, [names, value]);

  const show = useCallback((county: GuideCounty, districts: number[], focus = true) => {
    savePlace(county.name, districts);
    setView({ step: "out", county, districts });
    setParams(county.name, districts.length === 1 && county.districts.length > 1 ? districts[0] : null);
    document.title = `My races: ${county.name} County · THE VOTE`;
    if (focus) requestAnimationFrame(() => heading.current?.focus());
  }, []);

  const pick = useCallback((name: string, editing = false) => {
    setValue(name);
    setOpen(editing);
    setActive(-1);
    setError(false);
  }, []);

  const choose = useCallback((county: GuideCounty | null, focus = true) => {
    if (!county) {
      setError(true);
      input.current?.focus();
      return;
    }
    pick(county.name);
    if (county.districts.length > 1) {
      setView({ step: "split", county });
      setParams(county.name, null);
      if (focus) requestAnimationFrame(() => splitFirst.current?.focus());
      return;
    }
    show(county, county.districts, focus);
  }, [pick, show]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("change")) return;
    const asked = params.get("county");
    const county = asked ? canon(counties, asked) : null;
    const saved = readPlace();
    const place = saved ? canon(counties, saved.c) : null;
    const savedDistricts = saved && place ? saved.d.filter((d) => place.districts.includes(d)) : [];
    if (county) {
      setValue(county.name);
      const d = Number(params.get("d"));
      if (d && county.districts.includes(d)) show(county, [d], false); else if (place === county && savedDistricts.length) show(county, savedDistricts, false); else choose(county, false);
      return;
    }
    if (place) { setValue(place.name); show(place, savedDistricts.length ? savedDistricts : place.districts, false); }
  }, [counties, choose, show]);

  const onKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((n) => Math.min(n + 1, matches.length - 1));
    } else if (event.key === "ArrowUp") { event.preventDefault(); setActive((n) => Math.max(n - 1, 0)); } else if (event.key === "Escape") { setOpen(false); setActive(-1); } else if (event.key === "Enter") {
      event.preventDefault();
      const name = open && matches[active] ? matches[active] : (current?.name ?? (matches.length === 1 ? matches[0] : ""));
      choose(canon(counties, name));
    }
  };

  if (view.step === "out") {
    const { county, districts } = view;
    return (<section aria-labelledby="go-h">
        <div className="mt-[4px] pb-[0]">
          <p className="g-line [&_.ui-btn--ghost]:font-semibold flex flex-wrap items-center [gap:0_8px] text-[18px] font-semibold m-[0]">
            <span id="go-h" tabIndex={-1} ref={heading}><span className="sr">Your races in </span>{county.name} County</span>
            <span aria-hidden="true">·</span>
            <Button variant="ghost" size="sm" type="button" aria-label="Change county" onClick={() => {
                setView({ step: "ask" });
                setParams(null, null);
                requestAnimationFrame(() => input.current?.focus());
              }}>
              Change</Button>
          </p>
          {summary}
        </div>
        {sets.senate}
        {districts.map((district) => (<div key={district}>{sets[String(district)]}</div>))}</section>);
  }

  return (<>
      <section className="gq [@media(max-width:1000px)]:[grid-template-columns:minmax(0,_1fr)] [@media(max-width:1000px)]:[gap:40px] grid grid-cols-[5fr_6fr] gap-[48px] mt-[32px] [align-items:start]" aria-labelledby="gq-h">
        <div className="gq-c [&_.ui-btn--primary]:[align-self:flex-start] flex flex-col gap-[20px]">
          <h2 id="gq-h" className={sectionTitleClasses}>Which county do you vote in?</h2>
          <FilterField className="cbox relative">

            <div className="cb-w relative">
              <Input label="Your county" ref={input} id="gcounty" type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined} aria-invalid={error || undefined} aria-describedby={error ? "c-err" : undefined} autoComplete="off" autoCapitalize="words" placeholder="Start typing, for example Fayette" value={value} onChange={event => pick(event.target.value, true)} onFocus={() => setOpen(true)} onBlur={() => { setTimeout(() => setOpen(false), 120); if (current) setValue(current.name); }} onKeyDown={onKey}/>
              <ul className="cb-list [&_.cb-none]:[cursor:default] [&_.cb-none]:[color:var(--ink-2)] absolute z-[30] left-0 right-0 [top:calc(100%_+_4px)] m-0 p-[4px] [list-style:none] max-h-[240px] overflow-y-auto [background:var(--surface)] [border:1px_solid_var(--line-2)] rounded-card [box-shadow:0_8px_24px_rgba(20,43,73,.18)]" id={listId} role="listbox" aria-label={`${stateName} counties`} hidden={!open}>
                {matches.length ? ( matches.map((name, index) => (<li key={name} id={`${listId}-${index}`} role="option" aria-selected={index === active} onMouseDown={(event) => { event.preventDefault(); pick(name); }} >{name} County</li>)) ) : (<li className="cb-none" role="presentation">No {stateName} county matches that. Check the spelling.</li>)}</ul>
            </div>
            {error ? (<p className="err-msg text-(--err) flex gap-[6px] items-center text-[16px] font-semibold" id="c-err"><Icon name="warn" size="sm" />Choose a county from the list.</p>) : null}
          </FilterField>
          <div className="quick flex flex-wrap gap-3 items-center" role="group" aria-label="Largest counties"><span>Or pick one:</span>{quick.filter((name) => names.includes(name)).map((name) => (<Chip key={name} onClick={() => choose(canon(counties, name))}>{name}</Chip>))}</div>
          <Button variant="primary" type="button" onClick={() => choose(current)}>Show my races</Button>
        </div>
        <div className="gq-m [&_.mapbox]:[margin-top:0px] [&_.mapbox]:[background:var(--band)] [&_.mapbox]:[border-radius:var(--ui-r-card)] [&_.mapbox]:[padding:16px]">
          <div className="mapbox relative mt-[24px] plain">
            <svg className="kymap w-full h-auto block" viewBox={viewBox} role="img" aria-label={`Map of ${stateName}’s ${counties.length} counties${current ? `. ${current.name} County is selected.` : ""}`}>
              {counties.map((county) => (<path key={county.fips} className={`cty${current?.fips === county.fips ? " on" : ""}`} d={county.d} onClick={() => pick(county.name)}><title>{`${county.name} County`}</title></path>))}</svg>
          </div>
          <p className="gcap [@media(max-width:760px)]:[font-size:16px] mt-3 text-(--ink-2) text-[16px]" aria-live="polite">{current ? `${current.name} County: ${districtText(current.districts)}` : "Or select your county on the map."}</p></div>
      </section>
      {view.step === "split" ? (<Section className="gd [@media(max-width:760px)]:[padding:20px] [&_.row]:[margin:16px_0] mt-[40px] p-[28px] rounded-card [background:var(--band)]" headingId="gs-h" titleClassName={`${sectionTitleClasses} sm`} title={<>{view.county.name} County has {view.county.districts.length === 2 ? "two" : view.county.districts.length} House districts</>} sub="Pick the one on your voter card.">
          <div className="row flex flex-wrap gap-3 items-center">{view.county.districts.map((district, index) => (<Button key={district} ref={index === 0 ? splitFirst : undefined} variant="secondary" type="button" onClick={() => show(view.county, [district])} >District {district}</Button>))}</div>
          <p className="sec-sub">{view.county.clerkUrl ? (<><ExtLink href={view.county.clerkUrl}>Ask the {view.county.name} County clerk</ExtLink>{" · "}</>) : null}<Button variant="ghost" size="sm" type="button" onClick={() => show(view.county, view.county.districts)}>Show both</Button></p>
        </Section>) : null}
    </>);
}

export type TabPanel = { id: string; label: string; panel: ReactNode; };

export function Tabs({ label, tabs, param = "tab", listClass = "tabs", aliases, }: { label: string; tabs: TabPanel[]; param?: string; listClass?: string; aliases?: Record<string, string>; }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");

  useEffect(() => {
    const sync = () => {
      const raw = new URLSearchParams(location.search).get(param);
      const wanted = raw && aliases?.[raw] ? aliases[raw] : raw;
      setActive(tabs.some((tab) => tab.id === wanted) ? (wanted as string) : (tabs[0]?.id ?? ""));
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [tabs, param, aliases]);

  const choose = (id: string) => {
    setActive(id);
    const url = new URL(location.href);
    if (id === tabs[0]?.id) url.searchParams.delete(param); else url.searchParams.set(param, id);
    history.replaceState(history.state, "", url);
  };

  return <UiTabs label={label} tabs={tabs} idBase="pn" value={active} onChange={choose} variant={listClass === "seg" ? "segmented" : "underline"} />;
}

export type MoneyRace = { key: string; label: string; };

export function MoneyFilter({ races, sets }: { races: MoneyRace[]; sets: Record<string, ReactNode>; }) {
  const place = usePlace();
  const [shown, setShown] = useState<string[]>(["senate"]);

  useEffect(() => { setShown(place ? ["senate", ...place.d.map(String)] : ["senate"]); }, [place]);

  const toggle = (key: string) => setShown((now) => (now.includes(key) ? now.filter((row) => row !== key) : [...now, key]));

  return (<>
      <div className="mfil [&_a]:[min-height:44px] [&_a]:inline-flex [&_a]:items-center [&_p]:[margin:0px] [&_p]:[font-size:16px] grid gap-3 [margin:16px_0_8px]">
        {place ? (<p>Showing races for <b>{placeName(place)}</b>. <TextLink href="/ballot?change=1">Change county</TextLink></p>) : (<p className="flex flex-wrap items-center [gap:8px_12px]"><Chip className="pick-c" href={placeHref(null)}>Pick your county</Chip><span>to see only your races.</span></p>)}
        <div className="quick flex flex-wrap gap-3 items-center" role="group" aria-label="Races shown">{races.map((race) => (<Chip key={race.key} active={shown.includes(race.key)} onClick={() => toggle(race.key)}>{race.label}</Chip>))}</div>
      </div>
      {races.filter((race) => shown.includes(race.key)).map((race) => (<div key={race.key}>{sets[race.key]}</div>))}
      {shown.length === 0 ? <p className="missing-record">Pick a race above.</p> : null}
    </>);
}
