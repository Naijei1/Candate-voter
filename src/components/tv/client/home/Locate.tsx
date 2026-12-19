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
    <div className="match mt-[4px] [width:min(560px,_100%)] text-left [background:var(--surface-raised)] [border:1px_solid_var(--border-strong)] rounded-[12px] [padding:14px_16px]" role="status">
      <p className="match-h [&_.ui-btn--ghost]:ml-auto [&_.ui-btn--ghost]:min-h-[32px] flex items-center gap-[8px] flex-wrap text-(--text)">
        <Icon name="pin" size="sm" />
        <b>{match.label}</b>
        {onClear ? (
          <Button variant="ghost" size="sm" type="button" onClick={onClear}>Clear</Button>
        ) : null}
      </p>
      {"outside" in match ? (
        <>
          {match.races.length ? (
            <ul className={matchLClasses} role="list">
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
          <p className="mt-[6px] text-(--text-muted)">
            <Link href={`/states/${match.outside.toLowerCase()}`}>{stateName(match.outside)} federal races and members of Congress</Link>
            <br />State and county ballots are coming next.
          </p>
        </>
      ) : (
        <>
          <ul className={matchLClasses} role="list">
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
                          {person.name} ({person.partyTag}){person.won ? <>{" "}<strong className="won-h text-(--text) [@media(min-width:761px)]:text-[16px] inline-flex items-center ml-[8px] [padding:2px_8px] rounded-[6px] [font:700_14px/1.2_var(--sans)] tracking-[.04em] [vertical-align:1px] [background:transparent] [border:1px_solid_var(--text-muted)] [font:700_18px/1.2_var(--serif)] text-(--navy-800)">Won</strong></> : null}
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
    <div className="zipf mt-[28px] [&_.match]:mt-[14px] [&_.loc-note]:mt-[12px] [&_.loc-note]:[background:var(--surface)]">
      <form
        className="zipf-f flex items-center gap-[8px] [padding:6px_6px_6px_18px] rounded-[12px] max-w-[520px] [&_input]:[flex:1] [&_input]:min-w-0 [&_input]:min-h-[48px] [&_input]:[border:0] [&_input]:[background:none] [&_input]:[font:600_18px/1.2_var(--sans)] [&_input:focus-visible]:[outline:none] [&:focus-within]:[box-shadow:0_0_0_3px_var(--focus)] [@media(max-width:760px)]:flex-wrap [@media(max-width:760px)]:p-[10px] [@media(max-width:760px)]:[&_input]:[flex:1_1_140px] [@media(max-width:760px)]:[&_.ui-btn]:[flex:1_1_100%] [background:var(--surface-raised)] text-(--text) [border:1px_solid_var(--border-strong)] [&_.ic]:text-(--text-muted) [&_input]:text-(--text) [&_input]:font-normal [&:focus-within]:[border-color:var(--text)]"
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
          <p className="loc-note text-(--text) [background:rgb(20_23_26_/_75%)] rounded-[12px] [padding:10px_14px] text-[16px] text-left">{error} <Link href="/states">Pick a state</Link></p>
        ) : null}
        {match ? <MatchView match={match} races={races} onClear={() => { setMatch(null); setValue(""); inputRef.current?.focus(); }} /> : null}
      </div>
    </div>
  );
}

const matchLClasses = [
  "match-l [&_a]:grid [&_a]:grid-cols-[1fr_auto] [&_a]:[gap:2px_12px] [&_a]:items-center [&_a]:[padding:10px_12px]",
  "[&_a]:rounded-[12px] [&_a]:[background:var(--surface-2)] [&_a]:text-(--text) [&_a]:no-underline [&_a_b]:font-bold",
  "[&_a_span]:[grid-column:1] [&_a_span]:text-[16px] [&_a_span]:text-(--text-muted) [&_a_.ic]:[grid-row:1_/_span_2]",
  "[&_a_.ic]:[grid-column:2] [&_a:hover]:[background:var(--surface-raised)] [&_+_.ui-btn]:mt-[12px] grid gap-[8px]",
  "mt-[10px]",
].join(" ");
