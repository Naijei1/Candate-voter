"use client";
import { DocumentLink } from "@/components/ui/TextLink"; import { Button, Select } from "@/components/ui"; import React from "react"; import { useEffect, useRef, useState } from "react";
import { districtMapFor } from "@/lib/lookup/actions"; import type { GeoState } from "@/components/tv/UsGeoMap";
function label(code: string) { return code === "00" ? "At-large" : `District ${Number(code)}`; }
export function FederalMap({ state, back }: { state: GeoState; back: () => void; }) { const heading = useRef<HTMLHeadingElement>(null); const [map, setMap] = useState<Awaited<ReturnType<typeof districtMapFor>>>();
  const [active, setActive] = useState(""); const [attempt, setAttempt] = useState(0); useEffect(() => { heading.current?.focus(); }, [state.code]); useEffect(() => { let current = true;
    districtMapFor(state.code).catch(() => null).then((result) => { if (current) setMap(result); }); return () => { current = false; }; }, [state.code, attempt]);
  const picked = map?.districts.find((row) => row.district === active) ?? map?.districts[0]; return (<div className="grid gap-6 mt-8 lg:grid-cols-2 items-center"> <div> <div className="mt-5 card space-y-4">
          <h3 className="font-semibold my-4" ref={heading} tabIndex={-1}>{state.name}</h3>
          {picked && map ? (<Select label="U.S. House district" value={picked.district} onChange={(value) => setActive(value)} options={[...map.districts.map(({ district }) => ({ value: district, label: label(district) }))]} />) : null}
          <div aria-live="polite"> {picked ? (<> {picked.raceId ? <Button variant="secondary" size="sm" href={`/races/${picked.raceId}`}>{label(picked.district)} race</Button> : null}
                {picked.candidates.length ? (<ul className="grid gap-2" role="list">{picked.candidates.map((person) => <li key={person.id}>{person.name} · {person.party}</li>)}</ul>) : <p className="muted mb-4">Candidates for {label(picked.district)} are not in our records yet.</p>}
              </>) : map === undefined ? <p>Loading districts…</p> : (<><p>We couldn’t load this district map.</p><Button variant="secondary" size="sm" type="button" onClick={() => { setMap(undefined); setAttempt((n) => n + 1); }}>Try again</Button></>)}
          </div> <p>County ballots are coming next.</p> <Button variant="primary" size="sm" href={state.href}>Open {state.name}</Button>
          <Button variant="ghost" size="sm" className="mt-3 muted" type="button" onClick={back}>Back to the U.S. map</Button></div> </div> <div className="min-w-0">
        {map === undefined ? <div className="w-full aspect-4/3" aria-hidden="true" /> : null} {map && <div>
          <svg className="map-art w-full block overflow-visible" viewBox={map.viewBox} role="group" aria-label={`${state.name} congressional districts`}>
            {map.districts.map((row) => (<DocumentLink key={row.district} href={row.raceId ? `/races/${row.raceId}` : state.href} aria-label={label(row.district)} aria-current={picked === row ? "true" : undefined} onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); setActive(row.district); }}>
                <path className={`district-shape none${picked === row ? " on" : ""}`} d={row.d} fillRule="evenodd" /></DocumentLink>))}
            <g aria-hidden="true">{map.districts.filter((row) => row.labeled || row === picked).map((row) => (<text className="map-label sm" key={row.district} x={row.labelX} y={row.labelY}>{Number(row.district) || "AL"}</text>))}</g></svg>
        </div>}</div></div>); }
