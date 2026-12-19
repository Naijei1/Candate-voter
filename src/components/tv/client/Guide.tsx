"use client";
import { Button, Input, Chip } from "@/components/ui";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ExtLink } from "../ExtLink";
import { Icon } from "@/components/ui/Icon";
import { readPlace, savePlace } from "./device";

export type GuideCounty = { fips: string; name: string; d: string; districts: number[]; clerkUrl: string | null; };

function canon(counties: GuideCounty[], value: string): GuideCounty | null {
  const want = value
    .trim()
    .toLowerCase()
    .replace(/\s+county$/, "");
  return counties.find((county) => county.name.toLowerCase() === want) ?? null;
}

function districtText(districts: number[]): string {
  return districts.length > 1 ? `House Districts ${districts.join(" and ")}` : `House District ${districts[0]}`;
}

function setParams(county: string | null, district: number | null) {
  const url = new URL(location.href);
  url.searchParams.delete("change");
  if (county) url.searchParams.set("county", county);
  else url.searchParams.delete("county");
  if (district) url.searchParams.set("d", String(district));
  else url.searchParams.delete("d");
  history.replaceState(history.state, "", url);
}

type View = { step: "ask"; } | { step: "split"; county: GuideCounty; } | { step: "out"; county: GuideCounty; districts: number[]; };

export function CountyGuide({
  viewBox,
  counties,
  sets,
  stateName,
  quick,
  summary,
}: {
  viewBox: string;
  counties: GuideCounty[];
  sets: Record<string, ReactNode>;
  stateName: string;
  quick: readonly string[];
  summary?: ReactNode;
}) {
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
    const q = value
      .trim()
      .toLowerCase()
      .replace(/\s+county$/, "");
    if (!q) return names;
    return [...names.filter((name) => name.toLowerCase().startsWith(q)), ...names.filter((name) => !name.toLowerCase().startsWith(q) && name.toLowerCase().includes(q))];
  }, [names, value]);

  const show = (county: GuideCounty, districts: number[], focus = true) => {
    savePlace(county.name, districts);
    setView({ step: "out", county, districts });
    setParams(county.name, districts.length === 1 && county.districts.length > 1 ? districts[0] : null);
    document.title = `My races: ${county.name} County · THE VOTE`;
    if (focus) requestAnimationFrame(() => heading.current?.focus());
  };

  const choose = (county: GuideCounty | null, focus = true) => {
    if (!county) {
      setError(true);
      input.current?.focus();
      return;
    }
    setError(false);
    setValue(county.name);
    setOpen(false);
    if (county.districts.length > 1) {
      setView({ step: "split", county });
      setParams(county.name, null);
      if (focus) requestAnimationFrame(() => splitFirst.current?.focus());
      return;
    }
    show(county, county.districts, focus);
  };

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
      if (d && county.districts.includes(d)) show(county, [d], false);
      else if (place === county && savedDistricts.length) show(county, savedDistricts, false);
      else choose(county, false);
      return;
    }
    if (place) {
      setValue(place.name);
      show(place, savedDistricts.length ? savedDistricts : place.districts, false);
    }
  }, []);

  const pick = (name: string) => {
    setValue(name);
    setOpen(false);
    setActive(-1);
    setError(false);
  };

  const onKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((n) => Math.min(n + 1, matches.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((n) => Math.max(n - 1, 0));
    } else if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const name = open && matches[active] ? matches[active] : (current?.name ?? (matches.length === 1 ? matches[0] : ""));
      choose(canon(counties, name));
    }
  };

  if (view.step === "out") {
    const { county, districts } = view;
    return (
      <section aria-labelledby="go-h">
        <div className="mt-[4px] pb-[0]">
          <p className="g-line [&_>_span:first-child:focus]:[outline:none] [&_.ui-btn--ghost]:min-h-[44px] [&_.ui-btn--ghost]:font-semibold flex flex-wrap items-center [gap:0_8px] text-[18px] font-semibold m-[0]">
            <span id="go-h" tabIndex={-1} ref={heading}>
              <span className="sr">Your races in </span>
              {county.name} County
            </span>
            <span aria-hidden="true">·</span>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              aria-label="Change county"
              onClick={() => {
                setView({ step: "ask" });
                setParams(null, null);
                requestAnimationFrame(() => input.current?.focus());
              }}
            >
              Change
            </Button>
          </p>
          {summary}
        </div>
        {sets.senate}
        {districts.map((district) => (
          <div key={district}>{sets[String(district)]}</div>
        ))}
      </section>
    );
  }

  return (
    <>
      <section className="gq grid grid-cols-[5fr_6fr] gap-[48px] mt-[32px] [align-items:start] [@media(max-width:1000px)]:grid-cols-[minmax(0,_1fr)] [@media(max-width:1000px)]:gap-[40px]" aria-labelledby="gq-h">
        <div className="gq-c [&_.ui-btn--primary]:[align-self:flex-start] flex flex-col gap-[20px]">
          <h2 id="gq-h" className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">
            Which county do you vote in?
          </h2>
          <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold cbox relative">

            <div className="cb-w relative">
              <Input
                label="Your county"
                ref={input}
                id="gcounty"
                type="text"
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
                aria-invalid={error || undefined}
                aria-describedby={error ? "c-err" : undefined}
                autoComplete="off"
                autoCapitalize="words"
                placeholder="Start typing, for example Fayette"
                value={value}
                onChange={(event) => {
                  setValue(event.target.value);
                  setOpen(true);
                  setActive(-1);
                  setError(false);
                }}
                onFocus={() => setOpen(true)}
                onBlur={() => {
                  setTimeout(() => setOpen(false), 120);
                  if (current) setValue(current.name);
                }}
                onKeyDown={onKey}
              />
              <ul className="cb-list absolute z-[30] left-0 right-0 [top:calc(100%_+_4px)] m-0 p-[4px] [list-style:none] max-h-[240px] overflow-y-auto [background:var(--surface)] [border:1px_solid_var(--line-2)] rounded-[12px] [box-shadow:0_8px_24px_rgba(20,43,73,.18)] [&_li]:min-h-[44px] [&_li]:flex [&_li]:items-center [&_li]:[padding:0_12px] [&_li]:rounded-[12px] [&_li]:cursor-pointer [&_li]:text-[16px] [&_li]:text-(--ink) [&_li[aria-selected='true']]:[background:var(--navy)] [&_li[aria-selected='true']]:text-(--on-navy) [&_li:hover]:[background:var(--navy)] [&_li:hover]:text-(--on-navy) [&_.cb-none]:[cursor:default] [&_.cb-none]:text-(--ink-2) [&_.cb-none:hover]:[background:none] [&_.cb-none:hover]:text-(--ink-2)" id={listId} role="listbox" aria-label={`${stateName} counties`} hidden={!open}>
                {matches.length ? (
                  matches.map((name, index) => (
                    <li
                      key={name}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === active}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        pick(name);
                      }}
                    >
                      {name} County
                    </li>
                  ))
                ) : (
                  <li className="cb-none" role="presentation">
                    No {stateName} county matches that. Check the spelling.
                  </li>
                )}
              </ul>
            </div>
            {error ? (
              <p className="err-msg text-(--err) flex gap-[6px] items-center text-(--err) text-[16px] font-semibold" id="c-err">
                <Icon name="warn" size="sm" />
                Choose a county from the list.
              </p>
            ) : null}
          </div>
          <div className="quick flex flex-wrap gap-[8px] items-center [&_>_span]:text-[16px] [&_>_span]:text-(--ink-2) [&_>_span]:mr-[4px] [&_>_.chip:not([aria-pressed])]:min-h-[44px] [&_>_.chip:not([aria-pressed])]:[padding:0_4px] [&_>_.chip:not([aria-pressed])]:[border:0] [&_>_.chip:not([aria-pressed])]:rounded-none [&_>_.chip:not([aria-pressed])]:[background:none] [&_>_.chip:not([aria-pressed])]:text-(--accent-t) [&_>_.chip:not([aria-pressed])]:underline [&_>_.chip:not([aria-pressed])]:[text-underline-offset:3px] [&_>_.chip:not([aria-pressed])]:[font-weight:500] [&_>_.chip:not([aria-pressed])]:[box-shadow:none] [&:has(>_.chip:not([aria-pressed]))]:[gap:0_12px] [&:has(>_.chip:not([aria-pressed]))]:items-center" role="group" aria-label="Largest counties">
            <span>Or pick one:</span>
            {quick.filter((name) => names.includes(name)).map((name) => (
              <Chip key={name} onClick={() => choose(canon(counties, name))}>
                {name}
              </Chip>
            ))}
          </div>
          <Button variant="primary" type="button" onClick={() => choose(current)}>
            Show my races
          </Button>
        </div>
        <div className="gq-m [&_.mapbox]:mt-0 [&_.mapbox]:[background:var(--band)] [&_.mapbox]:rounded-[12px] [&_.mapbox]:p-[16px]">
          <div className="mapbox relative mt-[24px] [&.plain]:mt-[24px] [@media(max-width:760px)]:mt-[8px] [&.plain]:block plain">
            <svg className="kymap w-full h-auto block [&_a:focus-visible]:[outline:none] [&_.lbl.sm]:text-[18px] [&_.lbl.on]:[fill:var(--bg)]" viewBox={viewBox} role="img" aria-label={`Map of ${stateName}’s ${counties.length} counties${current ? `. ${current.name} County is selected.` : ""}`}>
              {counties.map((county) => (
                <path key={county.fips} className={`cty${current?.fips === county.fips ? " on" : ""}`} d={county.d} onClick={() => pick(county.name)}>
                  <title>{`${county.name} County`}</title>
                </path>
              ))}
            </svg>
          </div>
          <p className="gcap mt-[12px] text-(--ink-2) text-[16px] [@media(max-width:760px)]:text-[16px]" aria-live="polite">
            {current ? `${current.name} County: ${districtText(current.districts)}` : "Or select your county on the map."}
          </p>
        </div>
      </section>
      {view.step === "split" ? (
        <section className="gd mt-[40px] p-[28px] rounded-[12px] [background:var(--band)] [&_.row]:[margin:16px_0] [@media(max-width:760px)]:p-[20px]" aria-labelledby="gs-h">
          <h2 id="gs-h" className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">
            {view.county.name} County has {view.county.districts.length === 2 ? "two" : view.county.districts.length} House districts
          </h2>
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">Pick the one on your voter card.</p>
          <div className="row flex flex-wrap gap-[12px] items-center">
            {view.county.districts.map((district, index) => (
              <Button
                key={district}
                ref={index === 0 ? splitFirst : undefined}
                variant="secondary"
                type="button"
                onClick={() => show(view.county, [district])}
              >
                District {district}
              </Button>
            ))}
          </div>
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">
            {view.county.clerkUrl ? (
              <>
                <ExtLink href={view.county.clerkUrl}>Ask the {view.county.name} County clerk</ExtLink>
                {" · "}
              </>
            ) : null}
            <Button variant="ghost" size="sm" type="button" onClick={() => show(view.county, view.county.districts)}>
              Show both
            </Button>
          </p>
        </section>
      ) : null}
    </>
  );
}
