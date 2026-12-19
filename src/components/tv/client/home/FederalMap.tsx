"use client";
import { useEffect, useRef, useState } from "react";
import { GeoExplorer } from "@/components/GeoExplorer";
import { Button } from "@/components/ui";
import { districtMapFor } from "@/lib/actions";
import type { StateRow } from "../Maps";

type Props = { state: StateRow; back: () => void; initial?: string | null; };

export function FederalMap({ state, back, initial = null }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [map, setMap] = useState<Awaited<ReturnType<typeof districtMapFor>>>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!initial) heading.current?.focus();
  }, [state.code, initial]);

  useEffect(() => {
    let current = true;
    districtMapFor(state.code).catch(() => null).then(result => {
      if (current) setMap(result);
    });
    return () => { current = false; };
  }, [state.code, attempt]);

  return (
    <div className="mt-8 space-y-4">
      <h3 className="font-semibold" ref={heading} tabIndex={-1}>{state.name}</h3>
      {map && (
        <GeoExplorer
          {...map}
          kind="district"
          idBase="federal"
          label={state.name + " congressional districts"}
          selectLabel="U.S. House district"
          initial={initial ?? map.regions[0]?.id}
          panel={id => {
            const picked = map.regions.find(row => row.id === id);
            if (!picked) return null;
            return (
              <>
                <h4>{picked.label}</h4>
                {picked.href && <Button variant="primary" href={picked.href}>{picked.label} race</Button>}
                {picked.candidates.length ? (
                  <ul className="grid gap-2" role="list">
                    {picked.candidates.map(person => <li key={person.id}>{person.name} · {person.party}</li>)}
                  </ul>
                ) : <p>Candidates for {picked.label} are not in our records yet.</p>}
              </>
            );
          }}
        />
      )}
      {map === undefined && <p role="status">Loading districts…</p>}
      {map === null && (
        <div>
          <p>We couldn’t load this district map.</p>
          <Button variant="secondary" onClick={() => {
            setMap(undefined);
            setAttempt(previous => previous + 1);
          }}>Try again</Button>
        </div>
      )}
      {!state.covered && <p>County ballots are coming next.</p>}
      <Button variant="primary" href={state.href}>Open {state.name}</Button>
      <Button variant="ghost" onClick={back}>Back to the U.S. map</Button>
    </div>
  );
}
