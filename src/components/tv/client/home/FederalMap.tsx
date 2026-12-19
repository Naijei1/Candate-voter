"use client";
import { Button, Select } from "@/components/ui";
import React from "react";

import { useEffect, useRef, useState } from "react";
import { districtMapFor } from "@/lib/tv/district-map";
import type { GeoState } from "../../UsGeoMap";

function label(code: string) {
  return code === "00" ? "At-large" : `District ${Number(code)}`;
}

export function FederalMap({ state, back }: { state: GeoState; back: () => void; }) {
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
    <div className="em grid grid-cols-[minmax(280px,_380px)_minmax(0,_1fr)] gap-[40px] [align-items:start] [@media(max-width:1100px)]:grid-cols-[1fr] zoomed">
      <div className="em-side [@media(max-width:1100px)]:[order:2]">
        <div className="em-list mt-[20px] p-[22px] rounded-[12px] [background:linear-gradient(180deg,_var(--surface-2),_var(--surface))] [border:1px_solid_var(--border)] [box-shadow:var(--shadow)] [&_.field]:mb-[14px]">
          <h3 className="[font:700_28px/1.15_var(--serif)] text-(--text) [margin:8px_0_6px]" ref={heading} tabIndex={-1}>{state.name}</h3>
          {picked && map ? (
            <Select
              label="U.S. House district"
              value={picked.district}
              onChange={(value) => setActive(value)}
              options={[...map.districts.map(({ district }) => ({ value: district, label: label(district) }))]}
            />
          ) : null}
          <div aria-live="polite">
            {picked ? (
              <>
                {picked.raceId ? <Button variant="secondary" size="sm" href={`/races/${picked.raceId}`}>{label(picked.district)} race</Button> : null}
                {picked.candidates.length ? (
                  <ul className="em-ps [&.two]:grid-cols-[1fr] grid gap-[6px]" role="list">
                    {picked.candidates.map((person) => <li key={person.id}>{person.name} · {person.party}</li>)}
                  </ul>
                ) : <p className="text-(--text-muted) text-[16px] mb-[14px]">Candidates for {label(picked.district)} are not in our records yet.</p>}
              </>
            ) : map === undefined ? <p>Loading districts…</p> : (
              <>
                <p>We couldn’t load this district map.</p>
                <Button variant="secondary" size="sm" type="button" onClick={() => { setMap(undefined); setAttempt((n) => n + 1); }}>Try again</Button>
              </>
            )}
          </div>
          <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">County ballots are coming next.</p>
          <Button variant="primary" size="sm" href={state.href}>Open {state.name}</Button>
          <Button variant="ghost" size="sm" className="mt-[12px] text-(--text-muted)" type="button" onClick={back}>Back to the U.S. map</Button>
        </div>
      </div>
      <div className="min-w-0">
        {map === undefined ? <div className="em-zoom motion-reduce:[animation:none] [animation:em-in_.3s_ease-out] w-full [aspect-ratio:4_/_3]" aria-hidden="true" /> : null}
        {map && <div className="em-zoom motion-reduce:[animation:none] [animation:em-in_.3s_ease-out]">
          <svg className="em-svg [&_a]:[outline:none] w-full h-[auto] block [overflow:visible]" viewBox={map.viewBox} role="group" aria-label={`${state.name} congressional districts`}>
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
