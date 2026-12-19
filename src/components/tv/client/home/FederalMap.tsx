"use client";
import { GeoExplorer } from "@/components/GeoExplorer"; import { Button } from "@/components/ui";
import { useDistricts } from "@/lib/useElection"; import type { StateRow } from "../Maps";

type Props = { state: StateRow; back: () => void; initial?: string | null; };

export function FederalMap({ state, back, initial = null }: Props) {
  const { map, heading, retry } = useDistricts(state.code, initial);
  return <div className="mt-8 space-y-4"><h3 ref={heading} tabIndex={-1}>{state.name}</h3>
    {map && <GeoExplorer {...map} kind="district" idBase="federal" label={state.name + " congressional districts"}
      selectLabel="U.S. House district" initial={initial ?? map.regions[0]?.id} panel={id => {
        const row = map.regions.find(item => item.id === id);
        return row && <><h4>{row.label}</h4>{row.href && <Button variant="primary" href={row.href}>{row.label} race</Button>}
          {row.candidates.length ? <ul>{row.candidates.map(person => <li key={person.id}>{person.name} · {person.party}</li>)}</ul>
            : <p>Candidates for {row.label} are not in our records yet.</p>}</>; }} />}
    {map === undefined && <p role="status">Loading districts…</p>}
    {map === null && <p>We couldn’t load this district map. <Button onClick={retry}>Try again</Button></p>}
    {!state.covered && <p>County ballots are coming next.</p>}
    <Button variant="primary" href={state.href}>Open {state.name}</Button><Button variant="ghost" onClick={back}>Back to the U.S. map</Button></div>; }
