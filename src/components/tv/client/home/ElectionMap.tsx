"use client";
import { Button, Chip, Select, Tabs as UiTabs } from "@/components/ui";

import Link from "next/link";
import { countySlug } from "@/lib/local/slug";
import { useId, useState, type ReactNode } from "react";
import type { ElectionMapData, HomePerson, MapDistrict, MapOfficer } from "@/lib/tv/home";
import type { GeoState } from "../../UsGeoMap";
import { ExtLink } from "../../ExtLink";
import { Icon } from "@/components/ui/Icon";
import { FederalMap } from "./FederalMap";
import { UsGeoMapControls } from "../UsGeoMapControls";

type Level = "federal" | "officers" | "local";

const LEVELS: Array<{ id: Level; label: string; }> = [
  { id: "federal", label: "Federal" },
  { id: "officers", label: "State Officers" },
  { id: "local", label: "Local" },
];

function Person({ person }: { person: HomePerson; }) {
  return (
    <li>
      <Link className={`em-p flex items-center gap-[12px] [padding:8px_10px] rounded-[12px] no-underline text-(--text) min-h-[56px] [&:hover]:[background:rgb(var(--fg-rgb)_/_6%)] ${person.party}`} href={person.href}>
        <span className={emPhClasses}>{person.photo ? <img src={person.photo} alt="" loading="lazy" width={40} height={40} /> : <Icon name="user" size="sm" />}</span>
        <span className="em-pn [&_b]:text-[16px] flex flex-col min-w-0 text-[16px]">
          <b>{person.name}</b>
          <span className={`pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text) ${person.party}`}>{person.partyTag}</span>
        </span>
        {person.won ? <span className="won-h text-(--text) [@media(min-width:761px)]:text-[16px] inline-flex items-center ml-[8px] [padding:2px_8px] rounded-[6px] [font:700_14px/1.2_var(--sans)] tracking-[.04em] [vertical-align:1px] [background:transparent] [border:1px_solid_var(--text-muted)] [font:700_18px/1.2_var(--serif)] text-(--navy-800)">Won</span> : null}
      </Link>
    </li>
  );
}

function Officer({ row }: { row: MapOfficer; }) {
  return (
    <li className={`em-o flex items-center gap-[12px] [padding:8px_10px] rounded-[12px] no-underline text-(--text) min-h-[56px] ${row.party}`}>
      <span className={emPhClasses}>{row.photo ? <img src={row.photo} alt="" loading="lazy" width={40} height={40} /> : <Icon name="user" size="sm" />}</span>
      <span className="em-pn [&_b]:text-[16px] flex flex-col min-w-0 text-[16px]">
        <span className="text-[14px] text-(--text-subtle)">{row.office}</span>
        <b>{row.name}</b>
        <span className={`pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text) ${row.party}`}>{row.partyTag}</span>
      </span>
    </li>
  );
}

function DistrictMap({ data, active, onPick }: { data: ElectionMapData; active: string; onPick: (code: string) => void; }) {
  return (
    <svg className="em-svg [&_a]:[outline:none] w-full h-[auto] block [overflow:visible]" viewBox={data.districtViewBox} role="group" aria-label={`${data.state.name}’s ${data.districts.length} congressional districts`}>
      {data.districts.map((district) => (
        <a
          key={district.code}
          href={district.raceId ? `/races/${district.raceId}` : "#"}
          aria-label={`District ${district.number}${district.people.length ? `, ${district.people.length} candidates` : ""}`}
          aria-current={active === district.code ? "true" : undefined}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            onPick(district.code);
          }}
        >
          <path className={`em-d ${district.fill ?? "none"}${active === district.code ? " on" : ""}`} d={district.d} fillRule="evenodd" />
        </a>
      ))}
      <g aria-hidden="true">
        {data.districts.map((district) => (
          <text key={district.code} className={`em-l${district.small ? " sm" : ""}`} x={district.labelX} y={district.labelY}>
            {district.number || "AL"}
          </text>
        ))}
      </g>
    </svg>
  );
}

function Legend({ items }: { items: Array<[string, string]>; }) {
  return (
    <p className="em-key [&_span]:inline-flex [&_span]:items-center [&_span]:gap-[8px] flex flex-wrap [gap:6px_20px] mt-[14px] text-(--text-muted) text-[16px]">
      {items.map(([cls, label]) => (
        <span key={label}>
          <i className={`sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0] ${cls}`} />
          {label}
        </span>
      ))}
    </p>
  );
}

function aspect(viewBox: string): number | undefined {
  const [, , width, height] = viewBox.split(" ").map(Number);
  return width && height ? height / width : undefined;
}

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

  return (
    <div className={`em grid grid-cols-[minmax(280px,_380px)_minmax(0,_1fr)] gap-[40px] [align-items:start] [@media(max-width:1100px)]:grid-cols-[1fr]${zoomed ? " zoomed" : ""}`}>
      <div className="em-side [@media(max-width:1100px)]:[order:2]">
        <UiTabs
          idBase={base}
          label="Level of government"
          tabs={[...LEVELS]}
          value={level}
          onChange={id => chooseLevel(id as Level)}
          panelId={zoomed ? panelId : undefined}
        />

        {!zoomed ? (
          <div className="em-card mt-[20px] p-[22px] rounded-[12px] [background:linear-gradient(180deg,_var(--surface-2),_var(--surface))] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)]" aria-live="polite">
            <p className="[font:700_14px/1_var(--sans)] tracking-[0] text-(--text-subtle)">{hovered && !hovered.covered ? "Federal records" : "Full ballot guide"}</p>
            <p className="[font:700_28px/1.15_var(--serif)] text-(--text) [margin:8px_0_6px]">{hovered?.name ?? data.state.name}</p>
            {!hovered || hovered.covered ? (
              <>
                <p className="text-(--text-muted) text-[16px] mb-[14px]">
                  {data.state.houseDistricts} U.S. House districts · 1 Senate race · {data.state.counties} counties
                </p>
                <Button variant="primary" size="sm" type="button" onClick={() => zoomIn(data.state.code)}>
                  Zoom into {data.state.name}
                  <Icon name="arrow" size="sm" />
                </Button>
              </>
            ) : (
              <>
                <p className="text-(--text-muted) text-[16px] mb-[14px]">{hovered.houseDistricts} U.S. House {hovered.houseDistricts === 1 ? "district" : "districts"}</p>
                <Button variant="ghost" size="sm" href={hovered.href}>
                  Open {hovered.name}
                </Button>
              </>
            )}
          </div>
        ) : (
          <div className="em-list mt-[20px] p-[22px] rounded-[12px] [background:linear-gradient(180deg,_var(--surface-2),_var(--surface))] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] [&_.field]:mb-[14px]" id={panelId} role="tabpanel" aria-labelledby={`${base}-tab-${level}`} aria-live="polite">
            {level === "federal" ? (
              <>
                <div className="em-sub [&_button]:min-h-[44px] [&_button]:[padding:0_14px] [&_button]:rounded-[12px] [&_button]:[border:1px_solid_var(--border-strong)] [&_button]:[background:none] [&_button]:text-(--text-muted) [&_button]:[font:600_16px/1_var(--sans)] [&_button]:cursor-pointer [&_button[aria-pressed='true']]:[background:#fff] [&_button[aria-pressed='true']]:[color:#1B1E22] [&_button[aria-pressed='true']]:[border-color:#fff] flex gap-[6px] mb-[16px]" role="group" aria-label="Federal races">
                  <Chip active={fed === "house"} onClick={() => setFed("house")}>
                    House districts
                  </Chip>
                  <Chip active={fed === "senate"} onClick={() => setFed("senate")}>
                    Senate race
                  </Chip>
                </div>
                {fed === "house" && picked ? (
                  <>
                    <h3 className={emHClasses}>
                      <Link href={picked.raceId ? `/races/${picked.raceId}` : data.state.href}>{picked.title}</Link>
                    </h3>
                    <ul className="em-ps [&.two]:grid-cols-[1fr] grid gap-[6px]" role="list">
                      {picked.people.map((person) => (
                        <Person key={person.id} person={person} />
                      ))}
                    </ul>
                  </>
                ) : null}
                {fed === "senate" && data.senate ? (
                  <>
                    <h3 className={emHClasses}>
                      <Link href={`/races/${data.senate.raceId}`}>{data.senate.title}, {data.state.cycle}</Link>
                    </h3>
                    {data.senate.subtitle ? <p className="text-(--text-muted) text-[16px] mb-[14px]">{data.senate.subtitle}</p> : null}
                    <ul className="em-ps [&.two]:grid-cols-[1fr] grid gap-[6px]" role="list">
                      {data.senate.people.map((person) => (
                        <Person key={person.id} person={person} />
                      ))}
                    </ul>
                    <h3 className="em-h [&_a]:text-(--text) [&_a]:no-underline [&_a:hover]:underline [&.sm]:text-[18px] [&.sm]:mt-[20px] [&.sm]:text-(--text-muted) [font:700_22px/1.2_var(--serif)] [margin:0_0_10px] sm">Senators now</h3>
                    <ul className="em-ps [&.two]:grid-cols-[1fr] grid gap-[6px]" role="list">
                      {data.senators.map((row) => (
                        <Officer key={row.id} row={row} />
                      ))}
                    </ul>
                  </>
                ) : null}
              </>
            ) : null}
            {level === "officers" ? (
              <>
                <h3 className={emHClasses}>Statewide officers</h3>
                <p className="text-(--text-muted) text-[16px] mb-[14px]">Next election: November 2027. Candidate filings for 2027 are not in our records yet.</p>
                <ul className="em-ps [&.two]:grid-cols-[1fr] grid gap-[6px] two grid grid-cols-[1fr_1fr] gap-[48px] [align-items:start] [@media(max-width:1000px)]:grid-cols-[minmax(0,_1fr)] [@media(max-width:1000px)]:gap-[40px] [@media(min-width:1001px)]:[&_>_.claims]:[margin-top:calc(var(--sec-gap)_-_28px)] [@media(max-width:760px)]:[body:has(.phead)_&]:gap-0" role="list">
                  {data.officers.map((row) => (
                    <Officer key={row.id} row={row} />
                  ))}
                </ul>
                <p className="em-more [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:gap-[4px] flex flex-wrap [gap:4px_18px]">
                  <Link href="/officeholders">Who holds office now</Link>
                </p>
              </>
            ) : null}
            {level === "local" && pickedCounty ? (
              <>
                <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
                  <Select
                    label="County"
                    id={`${base}-county`}
                    value={county}
                    onChange={(value) => setCounty(value)}
                    options={[...data.counties.map((row) => ({ value: row.fips, label: row.name }))]}
                  />
                </div>
                <h3 className={emHClasses}>{pickedCounty.name} County</h3>
                <p className="text-(--text-muted) text-[16px] mb-[14px]">
                  Votes for U.S. Senate and {pickedCounty.districts.length > 1 ? `U.S. House Districts ${pickedCounty.districts.join(" and ")}` : `U.S. House District ${pickedCounty.districts[0]}`}.
                </p>
                <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">Local candidates, such as school board, jailer, clerk and mayor, are not in our records yet.</p>
                <p className="em-more [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:gap-[4px] flex flex-wrap [gap:4px_18px]">
                  <Link href={`/local/${countySlug(pickedCounty.name)}`}>{pickedCounty.name} County’s local offices</Link>
                  <Link href={`/ballot?county=${encodeURIComponent(pickedCounty.name)}`}>See {pickedCounty.name} County’s federal races</Link>
                  {pickedCounty.clerkUrl ? (
                    <ExtLink href={pickedCounty.clerkUrl} icon>
                      County clerk
                    </ExtLink>
                  ) : null}
                </p>
              </>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="mt-[12px] text-(--text-muted)"
              type="button"
              onClick={back}
            >
              <Icon name="left" size="sm" />
              Back to the U.S. map
            </Button>
          </div>
        )}
      </div>

      <div className="min-w-0">
        {!zoomed ? (
          <UsGeoMapControls className="em-us" onHot={(code) => setHover(code ?? data.state.code)} onZoom={zoomIn} zoomedFrom={returning ? selected : undefined} zoomAspect={aspect(data.districtViewBox)}>
            {usMap}
          </UsGeoMapControls>
        ) : (
          <div className="em-zoom motion-reduce:[animation:none] [animation:em-in_.3s_ease-out]">
            {level === "federal" && fed === "house" ? (
              <>
                <DistrictMap data={data} active={district} onPick={setDistrict} />
                <Legend items={[["rep", "Won by a Republican"], ["dem", "Won by a Democrat"]]} />
              </>
            ) : null}
            {level === "federal" && fed === "senate" ? (
              <>
                <svg className="em-svg [&_a]:[outline:none] w-full h-[auto] block [overflow:visible]" viewBox={data.countyViewBox} role="img" aria-label={`${data.state.name}. Every county votes in the U.S. Senate race.`}>
                  {data.counties.map((row) => (
                    <path key={row.fips} className={`em-c ${data.senate?.fill ?? "none"}`} d={row.d} />
                  ))}
                </svg>
                <Legend items={[[data.senate?.fill ?? "none", data.senate?.fill === "rep" ? "Senate seat won by a Republican" : data.senate?.fill === "dem" ? "Senate seat won by a Democrat" : "Every county votes in this race"]]} />
              </>
            ) : null}
            {level === "officers" ? (
              <svg className="em-svg [&_a]:[outline:none] w-full h-[auto] block [overflow:visible]" viewBox={data.countyViewBox} role="img" aria-label={`${data.state.name}. Statewide officers serve every county.`}>
                {data.counties.map((row) => (
                  <path key={row.fips} className="em-c none" d={row.d} />
                ))}
              </svg>
            ) : null}
            {level === "local" ? (
              <>
                <svg className="em-svg [&_a]:[outline:none] w-full h-[auto] block [overflow:visible]" viewBox={data.countyViewBox} role="img" aria-label={`Map of ${data.counties.length} counties. ${pickedCounty?.name ?? ""} County is selected. Use the County list to choose another.`}>
                  {data.counties.map((row) => (
                    <path key={row.fips} className={`em-c none pick${row.fips === county ? " on" : ""}`} d={row.d} onClick={() => setCounty(row.fips)}>
                      <title>{`${row.name} County`}</title>
                    </path>
                  ))}
                </svg>
                <Legend items={[["none", "County"], ["on", "Selected county"]]} />
              </>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

const emPhClasses = [
  "em-ph [&_img]:w-full [&_img]:h-full [&_img]:object-cover grid [place-items:center] w-[40px] h-[40px]",
  "rounded-[50%] overflow-hidden [background:var(--surface-raised)] flex-none",
  "[box-shadow:0_0_0_2px_var(--border-strong)] text-(--text-muted)",
].join(" ");

const emHClasses = [
  "em-h [&_a]:text-(--text) [&_a]:no-underline [&_a:hover]:underline [&.sm]:text-[18px] [&.sm]:mt-[20px]",
  "[&.sm]:text-(--text-muted) [font:700_22px/1.2_var(--serif)] [margin:0_0_10px]",
].join(" ");
