"use client";
import { TextLink } from "@/components/ui/TextLink";
import { Chip } from "@/components/ui";

import { useEffect, useState, type ReactNode } from "react";
import { placeHref, placeName } from "./device";
import { usePlace } from "./Yours";

export type MoneyRace = { key: string; label: string; };

export function MoneyFilter({ races, sets }: { races: MoneyRace[]; sets: Record<string, ReactNode>; }) {
  const place = usePlace();
  const [shown, setShown] = useState<string[]>(["senate"]);

  useEffect(() => {
    setShown(place ? ["senate", ...place.d.map(String)] : ["senate"]);
  }, [place]);

  const toggle = (key: string) => setShown((now) => (now.includes(key) ? now.filter((row) => row !== key) : [...now, key]));

  return (
    <>
      <div className="mfil grid gap-[12px] [margin:16px_0_8px]">
        {place ? (
          <p>Showing races for <b>{placeName(place)}</b>. <TextLink href="/ballot?change=1">Change county</TextLink></p>
        ) : (
          <p className="flex flex-wrap items-center [gap:8px_12px]">
            <Chip className="pick-c" href={placeHref(null)}>Pick your county</Chip>
            <span>to see only your races.</span>
          </p>
        )}
        <div className="quick flex flex-wrap gap-3 items-center" role="group" aria-label="Races shown">
          {races.map((race) => (
            <Chip key={race.key} active={shown.includes(race.key)} onClick={() => toggle(race.key)}>
              {race.label}
            </Chip>
          ))}
        </div>
      </div>
      {races
        .filter((race) => shown.includes(race.key))
        .map((race) => (
          <div key={race.key}>{sets[race.key]}</div>
        ))}
      {shown.length === 0 ? <p className="none text-(--ink-2) italic">Pick a race above.</p> : null}
    </>
  );
}
