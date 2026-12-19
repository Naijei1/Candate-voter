"use client";
import { Button, Input } from "@/components/ui";

import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import { HOUSE_SEATS } from "@/lib/data/at-large";
import { stateName } from "@/lib/data/states";
import { findRacesByZip } from "@/lib/lookup/find-races";
import { type ZipLookupPayload, normalizeZip, settleZipLookup, zipLookupErrorCopy } from "@/lib/lookup/zip-view";
import type { ZipRace } from "@/lib/tv/home";
import { Icon } from "@/components/ui/Icon";

export type MatchRace = { raceId: string; title: string; };
export type Match = { label: string; raceIds: string[]; } | { label: string; outside: string; races: MatchRace[]; };

function ordinal(n: number): string {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${tail}`;
}

export function zipInputCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{5}(?:-\d{4})?$/.test(trimmed)) return null;
  return normalizeZip(trimmed);
}

export function MatchView({ match, races, onClear }: { match: Match; races: Record<string, ZipRace>; onClear?: () => void; }) {
  return (
    <div className="match" role="status">
      <p className="match-h">
        <Icon name="pin" size="sm" />
        <b>{match.label}</b>
        {onClear ? (
          <Button variant="ghost" size="sm" type="button" onClick={onClear}>Clear</Button>
        ) : null}
      </p>
      {"outside" in match ? (
        <>
          {match.races.length ? (
            <ul className="match-l" role="list">
              {match.races.map((race) => (
                <li key={race.raceId}>
                  <Link href={`/races/${race.raceId}`}>
                    <b>{race.title}</b>
                    <span>Federal race records</span>
                    <Icon name="right" size="sm" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="match-n">
            <Link href={`/states/${match.outside.toLowerCase()}`}>{stateName(match.outside)} federal races and members of Congress</Link>
            <br />State and county ballots are coming next.
          </p>
        </>
      ) : (
        <>
          <ul className="match-l" role="list">
            {match.raceIds.map((raceId) => {
              const race = races[raceId];
              if (!race) return null;
              const shown = race.people.slice(0, 4);
              const extra = race.people.length - shown.length;
              return (
                <li key={raceId}>
                  <Link href={`/races/${raceId}`}>
                    <b>{race.title}</b>
                    <span>
                      {shown.map((person, index) => (
                        <Fragment key={`${person.name}-${index}`}>
                          {index > 0 ? " · " : ""}
                          {person.name} ({person.partyTag}){person.won ? <>{" "}<strong className="won-h">Won</strong></> : null}
                        </Fragment>
                      ))}
                      {extra > 0 ? ` and ${extra} more` : ""}
                    </span>
                    <Icon name="right" size="sm" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <Button variant="ghost" size="sm" href="/ballot">Kentucky ballot guide</Button>
        </>
      )}
    </div>
  );
}

export function zipMatch(payload: ZipLookupPayload, races: Record<string, ZipRace>): Match | null {
  const { zip, state, districts, senateRaceId } = payload;
  if (!state || !HOUSE_SEATS[state] || !districts.length) {
    return null;
  }
  const numbers = districts.map((row) => Number(row.district));
  const label =
    numbers.length > 1
      ? `ZIP ${zip} touches ${stateName(state)}’s Districts ${numbers.join(" and ")}. Your street address decides which one is yours.`
      : `ZIP ${zip} is in ${stateName(state)}’s ${numbers[0] === 0 ? "at-large" : ordinal(numbers[0])} Congressional District.`;
  if (state !== "KY") {
    const federal = (payload.races ?? []).map((race) => ({ raceId: race.raceId, title: race.title }));
    return { label, outside: state, races: federal };
  }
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
    if (!zip) {
      setError("Enter a 5-digit ZIP code.");
      return;
    }
    if (zip === "00000") {
      setError("That ZIP did not match a district.");
      return;
    }
    const ticket = ++flight.current;
    setPending(true);
    setError(null);
    const result = await settleZipLookup(findRacesByZip(zip, cycle).catch(() => ({ ok: false as const, reason: "unavailable" as const, message: null })));
    if (ticket !== flight.current) return;
    setPending(false);
    if (!result.ok) {
      setError(zipLookupErrorCopy(result));
      return;
    }
    const found = zipMatch(result.payload, races);
    if (found) setMatch(found);
    else setError("That ZIP did not match a district in the 50 states.");
  }

  return (
    <div className="zipf">
      <form
        className="zipf-f"
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending) void submit();
        }}
      >
        <Input
          ref={inputRef}
          leadingIcon="pin"
          clearable
          hideLabel
          label="ZIP code"
          id={`${id}-in`}
          name="zip"
          value={value}
          inputMode="numeric"
          autoComplete="postal-code"
          enterKeyHint="go"
          maxLength={10}
          placeholder="ZIP code, e.g. 42025"
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-out`}
          onChange={(event) => {
            setError(null);
            flight.current += 1;
            setPending(false);
            setMatch(null);
            setValue(event.target.value.replace(/[^\d-]/g, "").slice(0, 10));
          }}
        />
        <Button variant="primary" size="sm" type="submit" loading={pending}>{pending ? "Looking…" : "Find my races"}</Button>
      </form>
      <div id={`${id}-out`} aria-live="polite">
        {error ? (
          <p className="loc-note">{error} <Link href="/states">Pick a state</Link></p>
        ) : null}
        {match ? <MatchView match={match} races={races} onClear={() => { setMatch(null); setValue(""); inputRef.current?.focus(); }} /> : null}
      </div>
    </div>
  );
}
