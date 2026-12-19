"use client";
import { Button, Select } from "@/components/ui";

import Link from "next/link";
import { countySlug } from "@/lib/local/slug";
import { useState, type ReactNode } from "react";
import { ExtLink } from "../ExtLink";
import { Icon } from "@/components/ui/Icon";

const ZOOMS = [1, 1.5, 2, 3];

export function ZoomBox({ children }: { children: ReactNode; }) {
  const [level, setLevel] = useState(0);
  return (
    <div className="mapbox relative mt-[24px] [&.plain]:mt-[24px] [@media(max-width:760px)]:mt-[8px] [&.plain]:block">
      <div className="mapscroll [overflow:auto] [border-radius:var(--r)] [scrollbar-width:thin] [@media(max-width:760px)]:min-h-0" tabIndex={0} aria-label="Map. Use the zoom buttons, then scroll to pan.">
        <div className="mapinner w-full min-w-[100%] [transition:width_.2s]" style={{ width: `${ZOOMS[level] * 100}%` }}>
          {children}
        </div>
      </div>
      <div className="zoom absolute left-[12px] top-[12px] flex flex-col [background:var(--surface)] [border:1px_solid_var(--line)] rounded-[12px] [box-shadow:var(--shadow-pop)] overflow-hidden [&_button]:w-[48px] [&_button]:h-[48px] [&_button]:[border:0] [&_button]:[background:none] [&_button]:cursor-pointer [&_button]:grid [&_button]:[place-items:center] [&_button]:text-(--ink) [&_button_+_button]:[border-top:1px_solid_var(--line)] [&_button:hover]:[background:var(--band)] [&_button:disabled]:text-(--line-2) [&_button:disabled]:[cursor:default] [@media(max-width:760px)]:[&_button]:w-[44px] [@media(max-width:760px)]:[&_button]:h-[44px]" role="group" aria-label="Zoom">
        <Button
          variant="icon"
          type="button"
          aria-label="Zoom in"
          disabled={level === ZOOMS.length - 1}
          onClick={() => setLevel((n) => Math.min(n + 1, ZOOMS.length - 1))}
        >
          <Icon name="plus" />
        </Button>
        <Button
          variant="icon"
          type="button"
          aria-label="Zoom out"
          disabled={level === 0}
          onClick={() => setLevel((n) => Math.max(n - 1, 0))}
        >
          <Icon name="minus" />
        </Button>
      </div>
    </div>
  );
}

export type DistrictItem = { code: string; number: number; d: string; labelX: number; labelY: number; href: string; label: string; small?: boolean; };

export function DistrictPicker({ viewBox, title, districts, sets, after }: { viewBox: string; title: string; districts: DistrictItem[]; sets: Record<string, ReactNode>; after?: ReactNode; }) {
  const [active, setActive] = useState(districts[0]?.code ?? "");
  return (
    <>
      <ZoomBox>
        <svg className="kymap w-full h-auto block [&_a:focus-visible]:[outline:none] [&_.lbl.sm]:text-[18px] [&_.lbl.on]:[fill:var(--bg)]" viewBox={viewBox} role="group" aria-label={title}>
          {districts.map((district) => (
            <a
              key={district.code}
              href={district.href}
              aria-label={district.label}
              aria-current={active === district.code ? "true" : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                setActive(district.code);
              }}
            >
              <path className={`d${active === district.code ? " on" : ""}`} d={district.d} fillRule="evenodd" />
            </a>
          ))}
          <g aria-hidden="true">
            {districts.map((district) => (
              <text key={district.code} className={`lbl${district.small ? " sm" : ""}${active === district.code ? " on" : ""}`} x={district.labelX} y={district.labelY}>
                {district.number || "AL"}
              </text>
            ))}
          </g>
        </svg>
      </ZoomBox>
      <div className={legendClasses}>
        <span>
          <i className={swatchClasses} />
          House district
        </span>
        <span>
          <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0] on" />
          Selected district
        </span>
        <span className="hint block mt-[6px] text-[16px] text-(--ink-2) [&_a]:text-(--ink-2)">Select a district on the map.</span>
      </div>
      {after}
      <div className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]" aria-live="polite">
        {Object.entries(sets).map(([code, set]) => (
          <div key={code} hidden={code !== active}>
            {set}
          </div>
        ))}
      </div>
    </>
  );
}

export type CountyItem = { fips: string; name: string; d: string; districts: number[]; clerk: string | null; clerkUrl: string | null; };

function districtLine(districts: number[]): string {
  if (districts.length === 0) return "House district not in our records.";
  if (districts.length === 1) return `U.S. House District ${districts[0]}.`;
  return `U.S. House Districts ${districts.slice(0, -1).join(", ")} and ${districts[districts.length - 1]}.`;
}

export function CountyPicker({
  viewBox,
  counties,
  initial,
  statewide,
  rows,
  after,
}: {
  viewBox: string;
  counties: CountyItem[];
  initial: string;
  statewide: ReactNode;
  rows: Record<string, ReactNode>;
  after?: ReactNode;
}) {
  const [fips, setFips] = useState(initial);
  const county = counties.find((item) => item.fips === fips) ?? counties[0];
  if (!county) return null;
  return (
    <>
      <ZoomBox>
        <svg className="kymap w-full h-auto block [&_a:focus-visible]:[outline:none] [&_.lbl.sm]:text-[18px] [&_.lbl.on]:[fill:var(--bg)]" viewBox={viewBox} role="img" aria-label={`Map of ${counties.length} counties. ${county.name} County is selected.`}>
          {counties.map((item) => (
            <path key={item.fips} className={`cty${item.fips === county.fips ? " on" : ""}`} d={item.d} onClick={() => setFips(item.fips)}>
              <title>{`${item.name} County`}</title>
            </path>
          ))}
        </svg>
      </ZoomBox>
      <div className={legendClasses}>
        <span>
          <i className={swatchClasses} />
          County
        </span>
        <span>
          <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0] on" />
          Selected county
        </span>
      </div>
      {after}
      <div className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px] county-g [&_.rlist]:mt-[16px] [@media(max-width:1000px)]:grid-cols-[minmax(0,_1fr)] [@media(max-width:1000px)]:gap-[40px] grid [grid-template-columns:320px_1fr] gap-[48px] [align-items:start]">
        <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
          <Select
            label="County"
            id="cpick"
            value={county.fips}
            onChange={(value) => setFips(value)}
            options={[...counties.map((item) => ({ value: item.fips, label: item.name }))]}
          />
        </div>
        <div aria-live="polite">
          <h2 className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]">{county.name} County</h2>
          {county.clerk ? (
            <p className="mt-[8px]">
              County clerk: {county.clerk}.{" "}
              {county.clerkUrl ? (
                <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={county.clerkUrl} icon>
                  Clerk’s website
                </ExtLink>
              ) : null}
            </p>
          ) : null}
          <p className="mt-[8px]">{districtLine(county.districts)}</p>
          {county.districts.length > 1 ? <p className="note [background:var(--band)] [border-left:4px_solid_var(--navy)] [padding:12px_16px] rounded-[12px] mt-[12px] text-[16px] [border-left-color:var(--map-on)]">This county is split between House districts. Your street address decides which one is yours.</p> : null}
          <div className="rlist flex flex-col [border:0] rounded-none [background:none] overflow-hidden [&_>_*_+_*]:[border-top:1px_solid_var(--line)] [&_[hidden]]:hidden [&_.rrow.sr-row]:grid-cols-[48px_1fr_24px] [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border:0] [body:has(.crumbs,_.page-root)_&]:[border-top:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:rounded-none [body:has(.crumbs,_.page-root)_&]:[background:none] [&_.rrow]:[padding-inline:0]">
            {statewide}
            {county.districts.map((district) => (
              <div key={district}>{rows[String(district)]}</div>
            ))}
          </div>
          <p className="mt-[8px]">
            <Link href={`/ballot?county=${encodeURIComponent(county.name)}`}>Make these my races</Link>
          </p>
          <p className="mt-[8px]">
            <Link href={`/local/${countySlug(county.name)}`}>Local offices in {county.name} County</Link>
          </p>
        </div>
      </div>
    </>
  );
}

const legendClasses = [
  "legend flex flex-wrap [gap:8px_24px] mt-[12px] text-[16px] text-(--ink-2) items-center [&_span]:inline-flex",
  "[&_span]:items-center [&_span]:gap-[8px] [&_.hint]:ml-auto [@media(max-width:760px)]:[&_.hint]:ml-0",
].join(" ");

const swatchClasses = [
  "sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)]",
  "[&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff]",
  "[&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px]",
  "[&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)]",
  "[&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)]",
  "[&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)]",
  "[&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)]",
  "[&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0]",
].join(" ");
