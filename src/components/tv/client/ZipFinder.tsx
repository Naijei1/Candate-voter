"use client";
import { TextLink, Button, Icon, Input } from "@/components/ui";
import { stateName } from "@/lib/client";
import { useZip, type Match } from "@/lib/hooks";
import { type ZipRace } from "@/lib/view";
export function MatchView({ match, races, onClear }: { match: Match; races: Record<string, ZipRace>; onClear?: () => void; }) { return (<div className="card mt-3" role="status">
    <p className="flex items-center gap-2 flex-wrap"><Icon name="pin" size="sm" /><b>{match.label}</b>{onClear ? (<Button variant="ghost" size="sm" type="button" onClick={onClear}>Clear</Button>) : null}</p>
    <ul>{("outside" in match ? match.races : match.raceIds.map(raceId => ({ raceId, title: races[raceId].title }))).map(row =>
      <li key={row.raceId}><TextLink href={`/races/${row.raceId}`}>{row.title}</TextLink></li>)}</ul>
    {"outside" in match ? <TextLink href={`/states/${match.outside.toLowerCase()}`}>{stateName(match.outside)} federal records</TextLink>
      : <Button href="/ballot">Kentucky ballot guide</Button>}</div>); }
export function ZipFinder({ cycle, races, onMatch, id = "zip" }: { onMatch?: (state:string,district:string|null)=>void; cycle: number; races: Record<string, ZipRace>; id?: string; }) {
  const { value, setValue, match, setMatch, pending, setPending, error, setError, flight, inputRef, submit } = useZip(cycle, races, onMatch);
  return (<div className="max-w-xl my-6"> <form className="zip-fields flex gap-3 flex-wrap items-end" onSubmit={(event) => { event.preventDefault(); if (!pending) void submit(); }} >
    <Input ref={inputRef} leadingIcon="pin" clearable
      hideLabel label="ZIP code" id={`${id}-in`} name="zip" value={value} inputMode="numeric" autoComplete="postal-code" enterKeyHint="go" maxLength={10} placeholder="ZIP code, e.g. 42025" aria-invalid={error ? true : undefined} aria-describedby={`${id}-out`} onChange={(event) => {
        setError(null); flight.current += 1; setPending(false); setMatch(null); setValue(event.target.value.replace(/[^\d-]/g, "").slice(0, 10)); }} />
    <Button variant="primary" size="sm" type="submit" loading={pending}>{pending ? "Looking…" : "Find my races"}</Button> </form> <div id={`${id}-out`} aria-live="polite">
      {error ? (<p className="err">{error} <TextLink href="/states">Pick a state</TextLink></p>) : null}
      {match ? <MatchView match={match} races={races} onClear={() => { setMatch(null); setValue(""); inputRef.current?.focus(); }} /> : null}</div></div>); }
