"use client";
import { Chip } from "@/components/ui";

import Link from "next/link";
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
      <div className="mfil grid gap-[12px] [margin:16px_0_8px] [&_p]:m-0 [&_p]:text-[16px] [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [@media(min-width:761px)]:[&_p]:text-[16px]">
        {place ? (
          <p>Showing races for <b>{placeName(place)}</b>. <Link href="/ballot?change=1">Change county</Link></p>
        ) : (
          <p className="flex flex-wrap items-center [gap:8px_12px]">
            <Chip className="pick-c" href={placeHref(null)}>Pick your county</Chip>
            <span>to see only your races.</span>
          </p>
        )}
        <div className="quick flex flex-wrap gap-[8px] items-center [&_>_span]:text-[16px] [&_>_span]:text-(--ink-2) [&_>_span]:mr-[4px] [&_>_.chip:not([aria-pressed])]:min-h-[44px] [&_>_.chip:not([aria-pressed])]:[padding:0_4px] [&_>_.chip:not([aria-pressed])]:[border:0] [&_>_.chip:not([aria-pressed])]:rounded-none [&_>_.chip:not([aria-pressed])]:[background:none] [&_>_.chip:not([aria-pressed])]:text-(--accent-t) [&_>_.chip:not([aria-pressed])]:underline [&_>_.chip:not([aria-pressed])]:[text-underline-offset:3px] [&_>_.chip:not([aria-pressed])]:[font-weight:500] [&_>_.chip:not([aria-pressed])]:[box-shadow:none] [&:has(>_.chip:not([aria-pressed]))]:[gap:0_12px] [&:has(>_.chip:not([aria-pressed]))]:items-center mfil-c [@media(max-width:760px)]:[flex-wrap:nowrap] [@media(max-width:760px)]:overflow-x-auto [@media(max-width:760px)]:[scrollbar-width:none] [@media(max-width:760px)]:[margin-inline:-16px] [@media(max-width:760px)]:[padding:4px_40px_4px_16px] [@media(max-width:760px)]:[scroll-padding-inline:16px] [@media(max-width:760px)]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[&_.chip]:flex-none [@media(max-width:760px)]:[&_.chip]:whitespace-nowrap flex flex-wrap [gap:0_24px] [border-bottom:1px_solid_var(--border)]" role="group" aria-label="Races shown">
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
