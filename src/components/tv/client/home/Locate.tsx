"use client";
import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink";
import { Button, Input } from "@/components/ui";

import { Fragment, useRef, useState } from "react";
import { HOUSE_SEATS } from "@/lib/data/at-large";
import { stateName } from "@/lib/data/states";
import { findRacesByZip } from "@/lib/lookup/find-races";
import { type ZipLookupPayload, normalizeZip, settleZipLookup, zipLookupErrorCopy } from "@/lib/lookup/zip-view";
import type { ZipRace } from "@/lib/tv/home";
import { Icon } from "@/components/ui/Icon";

export type MatchRace = { raceId: string; title: string; };
export type Match = { label: string; raceIds: string[]; } | { label: string; outside: string; races: MatchRace[]; };

function ordinal(n: number): string { const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"; return `${n}${tail}`; }

export function zipInputCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{5}(?:-\d{4})?$/.test(trimmed)) return null;
  return normalizeZip(trimmed);
}

export function MatchView({ match, races, onClear }: { match: Match; races: Record<string, ZipRace>; onClear?: () => void; }) {
  return (<div className="match mt-[4px] [width:min(560px,_100%)] text-left [background:var(--surface-raised)] [border:1px_solid_var(--border-strong)] rounded-card [padding:14px_16px]" role="status">
      <p className="match-h [&_.ui-btn--ghost]:[margin-left:auto] flex items-center gap-[8px] flex-wrap text-(--text)"><Icon name="pin" size="sm" /><b>{match.label}</b>{onClear ? (<Button variant="ghost" size="sm" type="button" onClick={onClear}>Clear</Button>) : null}</p>
      {"outside" in match ? (<>
          {match.races.length ? (<ul className={matchLClasses} role="list">{match.races.map((race) => (<li key={race.raceId}><Link href={`/races/${race.raceId}`}><b>{race.title}</b><span>Federal race records</span><Icon name="right" size="sm" /></Link></li>))}</ul>) : null}
          <p className="mt-[6px] text-(--text-muted)"><TextLink href={`/states/${match.outside.toLowerCase()}`}>{stateName(match.outside)} federal races and members of Congress</TextLink><br />State and county ballots are coming next.</p>
        </>) : (<>
          <ul className={matchLClasses} role="list">
            {match.raceIds.map((raceId) => {
              const race = races[raceId];
              if (!race) return null;
              const shown = race.people.slice(0, 4);
              const extra = race.people.length - shown.length;
              return (<li key={raceId}>
                  <Link href={`/races/${raceId}`}>
                    <b>{race.title}</b>
                    <span>
                      {shown.map((person, index) => (<Fragment key={`${person.name}-${index}`}>
                          {index > 0 ? " · " : ""}
                          {person.name} ({person.partyTag}){person.won ? <>{" "}<strong className="won-h inline-flex items-center ml-2 px-2 py-0.5 font-semibold text-(--text) [border:1px_solid_var(--text-muted)]">Won</strong></> : null}</Fragment>))}
                      {extra > 0 ? ` and ${extra} more` : ""}
                    </span>
                    <Icon name="right" size="sm" /></Link></li>);
            })}
          </ul>
          <Button variant="ghost" size="sm" href="/ballot">Kentucky ballot guide</Button>
        </>)}</div>);
}

export function zipMatch(payload: ZipLookupPayload, races: Record<string, ZipRace>): Match | null {
  const { zip, state, districts, senateRaceId } = payload;
  if (!state || !HOUSE_SEATS[state] || !districts.length) { return null; }
  const numbers = districts.map((row) => Number(row.district));
  const label = numbers.length > 1 ? `ZIP ${zip} touches ${stateName(state)}’s Districts ${numbers.join(" and ")}. Your street address decides which one is yours.` : `ZIP ${zip} is in ${stateName(state)}’s ${numbers[0] === 0 ? "at-large" : ordinal(numbers[0])} Congressional District.`;
  if (state !== "KY") { const federal = (payload.races ?? []).map((race) => ({ raceId: race.raceId, title: race.title })); return { label, outside: state, races: federal }; }
  return { label, raceIds: [senateRaceId, ...districts.map((row) => row.raceId)].filter((raceId): raceId is string => Boolean(raceId && races[raceId])) };
}

export function ZipFinder({ cycle, races, id = "zip" }: { cycle: number; races: Record<string, ZipRace>; id?: string; }) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const flight = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit() {
    const zip = zipInputCode(value);
    setMatch(null);
    if (!zip) { setError("Enter a 5-digit ZIP code."); return; }
    if (zip === "00000") { setError("That ZIP did not match a district."); return; }
    const ticket = ++flight.current;
    setPending(true);
    setError(null);
    const result = await settleZipLookup(findRacesByZip(zip, cycle).catch(() => ({ ok: false as const, reason: "unavailable" as const, message: null })));
    if (ticket !== flight.current) return;
    setPending(false);
    if (!result.ok) { setError(zipLookupErrorCopy(result)); return; }
    const found = zipMatch(result.payload, races);
    if (found) setMatch(found); else setError("That ZIP did not match a district in the 50 states.");
  }

  return (<div className="zipf [&_.loc-note]:[margin-top:12px] [&_.loc-note]:[background:var(--surface)] [&_.match]:[margin-top:14px] mt-[28px]">
      <form className="zipf-f [@media(max-width:760px)]:[&_.ui-btn]:[flex:1_1_100%] [@media(max-width:760px)]:flex-wrap [@media(max-width:760px)]:[padding:10px] [&_.ic]:[color:var(--text-muted)] flex max-w-[520px] items-center gap-3" onSubmit={(event) => { event.preventDefault(); if (!pending) void submit(); }} >
        <Input ref={inputRef} leadingIcon="pin"
          clearable
          hideLabel label="ZIP code" id={`${id}-in`} name="zip" value={value} inputMode="numeric" autoComplete="postal-code" enterKeyHint="go" maxLength={10} placeholder="ZIP code, e.g. 42025" aria-invalid={error ? true : undefined} aria-describedby={`${id}-out`} onChange={(event) => {
            setError(null);
            flight.current += 1;
            setPending(false);
            setMatch(null);
            setValue(event.target.value.replace(/[^\d-]/g, "").slice(0, 10));
          }}/>
        <Button variant="primary" size="sm" type="submit" loading={pending}>{pending ? "Looking…" : "Find my races"}</Button>
      </form>
      <div id={`${id}-out`} aria-live="polite">
        {error ? (<p className="loc-note text-(--text) [background:rgb(20_23_26_/_75%)] rounded-card [padding:10px_14px] text-[16px] text-left">{error} <TextLink href="/states">Pick a state</TextLink></p>) : null}
        {match ? <MatchView match={match} races={races} onClear={() => { setMatch(null); setValue(""); inputRef.current?.focus(); }} /> : null}</div></div>);
}

const matchLClasses = "match-l grid gap-[8px] mt-[10px]";
