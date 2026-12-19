"use client";
import React from "react";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { districtMapFor } from "@/lib/tv/district-map";
import type { GeoState } from "../../UsGeoMap";

function label(code: string) {
  return code === "00" ? "At-large" : `District ${Number(code)}`;
}

export function FederalMap({ state, back }: { state: GeoState; back: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [map, setMap] = useState<Awaited<ReturnType<typeof districtMapFor>>>();
  const [active, setActive] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { heading.current?.focus(); }, [state.code]);
  useEffect(() => {
    let current = true;
    districtMapFor(state.code).catch(() => null).then((result) => {
      if (current) setMap(result);
    });
    return () => { current = false; };
  }, [state.code, attempt]);
  const picked = map?.districts.find((row) => row.district === active) ?? map?.districts[0];
  return (
    <div className="em zoomed">
      <div className="em-side">
        <div className="em-list">
          <h3 className="em-n" ref={heading} tabIndex={-1}>{state.name}</h3>
          {picked && map ? (
            <label className="field">
              U.S. House district
              <select className="input" value={picked.district} onChange={(event) => setActive(event.target.value)}>
                {map.districts.map(({ district }) => <option key={district} value={district}>{label(district)}</option>)}
              </select>
            </label>
          ) : null}
          <div aria-live="polite">
            {picked ? (
              <>
                {picked.raceId ? <Link className="btn outline sm" href={`/races/${picked.raceId}`}>{label(picked.district)} race</Link> : null}
                {picked.candidates.length ? (
                  <ul className="em-ps" role="list">
                    {picked.candidates.map((person) => <li key={person.id}>{person.name} · {person.party}</li>)}
                  </ul>
                ) : <p className="em-f">Candidates for {label(picked.district)} are not in our records yet.</p>}
              </>
            ) : map === undefined ? <p>Loading districts…</p> : (
              <>
                <p>We couldn’t load this district map.</p>
                <button className="btn outline sm" type="button" onClick={() => { setMap(undefined); setAttempt((n) => n + 1); }}>Try again</button>
              </>
            )}
          </div>
          <p className="em-soon">County ballots are coming next.</p>
          <Link className="btn primary sm" href={state.href}>Open {state.name}</Link>
          <button className="linkbtn em-back" type="button" onClick={back}>Back to the U.S. map</button>
        </div>
      </div>
      <div className="em-stage">
        {map === undefined ? <div className="em-zoom em-wait" aria-hidden="true" /> : null}
        {map && <div className="em-zoom">
          <svg className="em-svg" viewBox={map.viewBox} role="group" aria-label={`${state.name} congressional districts`}>
            {map.districts.map((row) => (
              <a key={row.district} href={row.raceId ? `/races/${row.raceId}` : state.href}
                aria-label={label(row.district)} aria-current={picked === row ? "true" : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                  event.preventDefault();
                  setActive(row.district);
                }}>
                <path className={`em-d none${picked === row ? " on" : ""}`} d={row.d} fillRule="evenodd" />
              </a>
            ))}
            <g aria-hidden="true">
              {map.districts.filter((row) => row.labeled || row === picked).map((row) => (
                <text className="em-l sm" key={row.district} x={row.labelX} y={row.labelY}>{Number(row.district) || "AL"}</text>
              ))}
            </g>
          </svg>
        </div>}
      </div>
    </div>
  );
}
