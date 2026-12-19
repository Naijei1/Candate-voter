"use client";

import Link from "next/link";
import { countySlug } from "@/lib/local/slug";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { ElectionMapData, HomePerson, MapDistrict, MapOfficer } from "@/lib/tv/home";
import type { GeoState } from "../../UsGeoMap";
import { ExtLink } from "../../ExtLink";
import { Icon } from "@/components/ui/Icon";
import { FederalMap } from "./FederalMap";
import { UsGeoMapControls } from "../UsGeoMapControls";

type Level = "federal" | "officers" | "local";

const LEVELS: Array<{ id: Level; label: string }> = [
  { id: "federal", label: "Federal" },
  { id: "officers", label: "State Officers" },
  { id: "local", label: "Local" },
];

function Person({ person }: { person: HomePerson }) {
  return (
    <li>
      <Link className={`em-p ${person.party}`} href={person.href}>
        <span className="em-ph">{person.photo ? <img src={person.photo} alt="" loading="lazy" width={40} height={40} /> : <Icon name="user" size="sm" />}</span>
        <span className="em-pn">
          <b>{person.name}</b>
          <span className={`pt ${person.party}`}>{person.partyTag}</span>
        </span>
        {person.won ? <span className="won-h">Won</span> : null}
      </Link>
    </li>
  );
}

function Officer({ row }: { row: MapOfficer }) {
  return (
    <li className={`em-o ${row.party}`}>
      <span className="em-ph">{row.photo ? <img src={row.photo} alt="" loading="lazy" width={40} height={40} /> : <Icon name="user" size="sm" />}</span>
      <span className="em-pn">
        <span className="em-off">{row.office}</span>
        <b>{row.name}</b>
        <span className={`pt ${row.party}`}>{row.partyTag}</span>
      </span>
    </li>
  );
}

function DistrictMap({ data, active, onPick }: { data: ElectionMapData; active: string; onPick: (code: string) => void }) {
  return (
    <svg className="em-svg" viewBox={data.districtViewBox} role="group" aria-label={`${data.state.name}’s ${data.districts.length} congressional districts`}>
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

function Legend({ items }: { items: Array<[string, string]> }) {
  return (
    <p className="em-key">
      {items.map(([cls, label]) => (
        <span key={label}>
          <i className={`sw ${cls}`} />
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

export function ElectionMap({ data, states, usMap }: { data: ElectionMapData; states: GeoState[]; usMap: ReactNode }) {
  const base = useId().replace(/:/g, "");
  const [zoomed, setZoomed] = useState(false);
  const [selected, setSelected] = useState<string>(data.state.code);
  const [returning, setReturning] = useState(false);
  const [level, setLevel] = useState<Level>("federal");
  const [fed, setFed] = useState<"house" | "senate">("house");
  const [district, setDistrict] = useState(data.districts[0]?.code ?? "");
  const [county, setCounty] = useState(data.counties.find((row) => row.name === "Marshall")?.fips ?? data.counties[0]?.fips ?? "");
  const [hover, setHover] = useState<string>(data.state.code);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hovered = states.find((row) => row.code === hover) ?? null;
  const picked: MapDistrict | undefined = data.districts.find((row) => row.code === district);
  const pickedCounty = data.counties.find((row) => row.fips === county);

  const zoomIn = (code: string) => {
    setSelected(code);
    setLevel("federal");
    setReturning(false);
    setZoomed(true);
    window.requestAnimationFrame(() => tabRefs.current[0]?.focus());
  };

  const chooseLevel = (next: Level) => {
    setSelected(data.state.code);
    setLevel(next);
    setReturning(false);
    setZoomed(true);
  };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + LEVELS.length) % LEVELS.length;
    chooseLevel(LEVELS[next].id);
    tabRefs.current[next]?.focus();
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
    <div className={`em${zoomed ? " zoomed" : ""}`}>
      <div className="em-side">
        <div className="em-seg" role="tablist" aria-label="Level of government">
          {LEVELS.map((item, index) => (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              id={`${base}-${item.id}`}
              role="tab"
              type="button"
              aria-selected={level === item.id}
              aria-controls={zoomed ? panelId : undefined}
              tabIndex={level === item.id ? 0 : -1}
              onClick={() => chooseLevel(item.id)}
              onKeyDown={(event) => onTabKey(event, index)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {!zoomed ? (
          <div className="em-card" aria-live="polite">
            <p className="em-k">{hovered && !hovered.covered ? "Federal records" : "Full ballot guide"}</p>
            <p className="em-n">{hovered?.name ?? data.state.name}</p>
            {!hovered || hovered.covered ? (
              <>
                <p className="em-f">
                  {data.state.houseDistricts} U.S. House districts · 1 Senate race · {data.state.counties} counties
                </p>
                <button className="btn primary sm" type="button" onClick={() => zoomIn(data.state.code)}>
                  Zoom into {data.state.name}
                  <Icon name="arrow" size="sm" />
                </button>
              </>
            ) : (
              <>
                <p className="em-f">{hovered.houseDistricts} U.S. House {hovered.houseDistricts === 1 ? "district" : "districts"}</p>
                <Link className="btn ghost sm" href={hovered.href}>
                  Open {hovered.name}
                </Link>
              </>
            )}
          </div>
        ) : (
          <div className="em-list" id={panelId} role="tabpanel" aria-labelledby={`${base}-${level}`} aria-live="polite">
            {level === "federal" ? (
              <>
                <div className="em-sub" role="group" aria-label="Federal races">
                  <button type="button" aria-pressed={fed === "house"} onClick={() => setFed("house")}>
                    House districts
                  </button>
                  <button type="button" aria-pressed={fed === "senate"} onClick={() => setFed("senate")}>
                    Senate race
                  </button>
                </div>
                {fed === "house" && picked ? (
                  <>
                    <h3 className="em-h">
                      <Link href={picked.raceId ? `/races/${picked.raceId}` : data.state.href}>{picked.title}</Link>
                    </h3>
                    <ul className="em-ps" role="list">
                      {picked.people.map((person) => (
                        <Person key={person.id} person={person} />
                      ))}
                    </ul>
                  </>
                ) : null}
                {fed === "senate" && data.senate ? (
                  <>
                    <h3 className="em-h">
                      <Link href={`/races/${data.senate.raceId}`}>{data.senate.title}, {data.state.cycle}</Link>
                    </h3>
                    {data.senate.subtitle ? <p className="em-f">{data.senate.subtitle}</p> : null}
                    <ul className="em-ps" role="list">
                      {data.senate.people.map((person) => (
                        <Person key={person.id} person={person} />
                      ))}
                    </ul>
                    <h3 className="em-h sm">Senators now</h3>
                    <ul className="em-ps" role="list">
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
                <h3 className="em-h">Statewide officers</h3>
                <p className="em-f">Next election: November 2027. Candidate filings for 2027 are not in our records yet.</p>
                <ul className="em-ps two" role="list">
                  {data.officers.map((row) => (
                    <Officer key={row.id} row={row} />
                  ))}
                </ul>
                <p className="em-more">
                  <Link href="/officeholders">Who holds office now</Link>
                </p>
              </>
            ) : null}
            {level === "local" && pickedCounty ? (
              <>
                <div className="field">
                  <label htmlFor={`${base}-county`}>County</label>
                  <select id={`${base}-county`} className="input" value={county} onChange={(event) => setCounty(event.target.value)}>
                    {data.counties.map((row) => (
                      <option key={row.fips} value={row.fips}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </div>
                <h3 className="em-h">{pickedCounty.name} County</h3>
                <p className="em-f">
                  Votes for U.S. Senate and {pickedCounty.districts.length > 1 ? `U.S. House Districts ${pickedCounty.districts.join(" and ")}` : `U.S. House District ${pickedCounty.districts[0]}`}.
                </p>
                <p className="em-soon">Local candidates, such as school board, jailer, clerk and mayor, are not in our records yet.</p>
                <p className="em-more">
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
            <button
              className="linkbtn em-back"
              type="button"
              onClick={back}
            >
              <Icon name="left" size="sm" />
              Back to the U.S. map
            </button>
          </div>
        )}
      </div>

      <div className="em-stage">
        {!zoomed ? (
          <UsGeoMapControls className="em-us" onHot={(code) => setHover(code ?? data.state.code)} onZoom={zoomIn} zoomedFrom={returning ? selected : undefined} zoomAspect={aspect(data.districtViewBox)}>
            {usMap}
          </UsGeoMapControls>
        ) : (
          <div className="em-zoom">
            {level === "federal" && fed === "house" ? (
              <>
                <DistrictMap data={data} active={district} onPick={setDistrict} />
                <Legend items={[["rep", "Won by a Republican"], ["dem", "Won by a Democrat"]]} />
              </>
            ) : null}
            {level === "federal" && fed === "senate" ? (
              <>
                <svg className="em-svg" viewBox={data.countyViewBox} role="img" aria-label={`${data.state.name}. Every county votes in the U.S. Senate race.`}>
                  {data.counties.map((row) => (
                    <path key={row.fips} className={`em-c ${data.senate?.fill ?? "none"}`} d={row.d} />
                  ))}
                </svg>
                <Legend items={[[data.senate?.fill ?? "none", data.senate?.fill === "rep" ? "Senate seat won by a Republican" : data.senate?.fill === "dem" ? "Senate seat won by a Democrat" : "Every county votes in this race"]]} />
              </>
            ) : null}
            {level === "officers" ? (
              <svg className="em-svg" viewBox={data.countyViewBox} role="img" aria-label={`${data.state.name}. Statewide officers serve every county.`}>
                {data.counties.map((row) => (
                  <path key={row.fips} className="em-c none" d={row.d} />
                ))}
              </svg>
            ) : null}
            {level === "local" ? (
              <>
                <svg className="em-svg" viewBox={data.countyViewBox} role="img" aria-label={`Map of ${data.counties.length} counties. ${pickedCounty?.name ?? ""} County is selected. Use the County list to choose another.`}>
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
