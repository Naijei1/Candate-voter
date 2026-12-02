"use client";

import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { ElectionMapData, HomePerson, MapDistrict, MapOfficer } from "@/lib/tv/home";
import { ExtLink } from "../../ExtLink";
import { Icon } from "../../Icon";

export type Tile = { code: string; name: string; row: number; col: number; covered: boolean; href: string };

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

/** Arrow keys move between tiles by grid position; one tile holds the tab stop. */
function useTileFocus(tiles: Tile[], start: string) {
  const [stop, setStop] = useState(start);
  const refs = useRef(new Map<string, HTMLElement>());
  const onKeyDown = (event: KeyboardEvent<HTMLElement>, code: string) => {
    const here = tiles.find((tile) => tile.code === code);
    if (!here) return;
    const step: Record<string, [number, number]> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] };
    let next: Tile | undefined;
    if (event.key === "Home") next = tiles[0];
    else if (event.key === "End") next = tiles[tiles.length - 1];
    else if (step[event.key]) {
      const [dr, dc] = step[event.key];
      const candidates = tiles.filter((tile) => (dr === 0 ? tile.row === here.row && Math.sign(tile.col - here.col) === dc : Math.sign(tile.row - here.row) === dr));
      next = candidates.sort((a, b) => Math.abs(a.row - here.row) + Math.abs(a.col - here.col) * (dr === 0 ? 1 : 0.5) - (Math.abs(b.row - here.row) + Math.abs(b.col - here.col) * (dr === 0 ? 1 : 0.5)))[0];
    } else return;
    event.preventDefault();
    if (!next) return;
    setStop(next.code);
    refs.current.get(next.code)?.focus();
  };
  return { stop, setStop, refs, onKeyDown };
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

export function ElectionMap({ data, tiles }: { data: ElectionMapData; tiles: Tile[] }) {
  const base = useId().replace(/:/g, "");
  const [zoomed, setZoomed] = useState(false);
  const [level, setLevel] = useState<Level>("federal");
  const [fed, setFed] = useState<"house" | "senate">("house");
  const [district, setDistrict] = useState(data.districts[0]?.code ?? "");
  const [county, setCounty] = useState(data.counties.find((row) => row.name === "Marshall")?.fips ?? data.counties[0]?.fips ?? "");
  const [hover, setHover] = useState<string>(data.state.code);
  const tileFocus = useTileFocus(tiles, data.state.code);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hovered = tiles.find((tile) => tile.code === hover) ?? null;
  const picked: MapDistrict | undefined = data.districts.find((row) => row.code === district);
  const pickedCounty = data.counties.find((row) => row.fips === county);

  const chooseLevel = (next: Level) => {
    setLevel(next);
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
              aria-selected={zoomed && level === item.id}
              aria-controls={zoomed ? panelId : undefined}
              tabIndex={(zoomed ? level === item.id : index === 0) ? 0 : -1}
              onClick={() => chooseLevel(item.id)}
              onKeyDown={(event) => onTabKey(event, index)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {!zoomed ? (
          <div className="em-card" aria-live="polite">
            <p className="em-k">{hovered?.covered ? "Covered now" : "Coming later"}</p>
            <p className="em-n">{hovered?.name ?? data.state.name}</p>
            {hovered?.covered ? (
              <>
                <p className="em-f">
                  {data.state.houseDistricts} U.S. House districts · 1 Senate race · {data.state.counties} counties
                </p>
                <button className="btn red sm" type="button" onClick={() => setZoomed(true)}>
                  Zoom into {data.state.name}
                  <Icon name="arrow" size="sm" />
                </button>
              </>
            ) : (
              <>
                <p className="em-f">District outlines only. No candidate data yet.</p>
                {hovered ? (
                  <Link className="btn ghost sm" href={hovered.href}>
                    See {hovered.name} outlines
                  </Link>
                ) : null}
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
                <p className="em-soon">
                  <span className="soon">Coming next</span> The full county ballot: school board, jailer, clerk, mayor and more.
                </p>
                <p className="em-more">
                  <Link href={`/ballot?county=${encodeURIComponent(pickedCounty.name)}`}>See {pickedCounty.name} County’s federal races</Link>
                  {pickedCounty.clerkUrl ? (
                    <ExtLink href={pickedCounty.clerkUrl} icon>
                      County clerk
                    </ExtLink>
                  ) : null}
                </p>
              </>
            ) : null}
            <button className="linkbtn em-back" type="button" onClick={() => setZoomed(false)}>
              <Icon name="left" size="sm" />
              Back to the U.S. map
            </button>
          </div>
        )}
      </div>

      <div className="em-stage">
        {!zoomed ? (
          <div className="em-tiles" role="group" aria-label="United States, one tile per state. Use arrow keys to move between states.">
            {tiles.map((tile) => {
              const common = {
                ref: (node: HTMLElement | null) => {
                  if (node) tileFocus.refs.current.set(tile.code, node);
                },
                className: `em-tile${tile.covered ? " live" : ""}`,
                style: { gridRow: tile.row, gridColumn: tile.col },
                tabIndex: tileFocus.stop === tile.code ? 0 : -1,
                onKeyDown: (event: KeyboardEvent<HTMLElement>) => tileFocus.onKeyDown(event, tile.code),
                onFocus: () => {
                  tileFocus.setStop(tile.code);
                  setHover(tile.code);
                },
                onMouseEnter: () => setHover(tile.code),
                "aria-label": `${tile.code}: ${tile.name}, ${tile.covered ? "covered. Zoom in" : "district outlines only"}`,
              };
              return tile.covered ? (
                <button key={tile.code} type="button" {...common} onClick={() => setZoomed(true)}>
                  {tile.code}
                </button>
              ) : (
                <Link key={tile.code} href={tile.href} {...common}>
                  {tile.code}
                </Link>
              );
            })}
          </div>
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
