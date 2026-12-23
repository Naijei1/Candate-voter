"use client";
import { usePlace } from "@/components/tv/client/Follow";
import { Chip, TextLink } from "@/components/ui";
import { SelectMenu } from "@/components/select-menu";
import { placeName } from "@/lib/hooks";
import { startTransition, useEffect, useState, type ReactNode } from "react";
export type MoneyRace = { key: string; label: string };
export function MoneyFilter({ races, sets }: { races: MoneyRace[]; sets: Record<string, ReactNode> }) {
  const place = usePlace();
  const [shown, setShown] = useState<string[]>(["senate"]);
  useEffect(() => {
    setShown(place ? ["senate", ...place.d.map(String)] : ["senate"]);
  }, [place]);
  const toggle = (key: string) =>
    setShown((now) => (now.includes(key) ? now.filter((row) => row !== key) : [...now, key]));
  return (
    <>
      {" "}
      <div className="grid gap-3 my-4">
        {place ? (
          <p>
            Showing races for <b>{placeName(place)}</b>.{" "}
            <TextLink href="/states/ky/ballot?change=1">Change county</TextLink>
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-3">
            <Chip href="/states/ky/ballot">Pick your county</Chip>
            <span>to see only your races.</span>
          </p>
        )}
        <div className="quick flex flex-wrap gap-3 items-center" role="group" aria-label="Races shown">
          {races.map((race) => (
            <Chip
              key={race.key}
              active={shown.includes(race.key)}
              onClick={() => startTransition(() => toggle(race.key))}
            >
              {race.label}
            </Chip>
          ))}
        </div>
      </div>{" "}
      {races
        .filter((race) => shown.includes(race.key))
        .map((race) => (
          <div className="pane-in" key={race.key}>
            {sets[race.key]}
          </div>
        ))}{" "}
      {shown.length === 0 ? <p className="missing-record">Pick a race above.</p> : null}{" "}
    </>
  );
}

type Campaign = { id: string; name: string; raised: number | null; content: ReactNode };
export function CampaignList({ title, rows }: { title: string; rows: Campaign[] }) {
  const [sort, setSort] = useState("default");
  const ordered = [...rows];
  if (sort === "name") ordered.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "raised")
    ordered.sort((a, b) =>
      a.raised === null ? Number(b.raised !== null) : b.raised === null ? -1 : b.raised - a.raised,
    );
  return (
    <>
      <div className="pick-w">
        <SelectMenu
          label={"Sort candidates for " + title}
          value={sort}
          onChange={(value) => startTransition(() => setSort(value))}
          options={[
            { value: "default", label: "Default order" },
            { value: "raised", label: "Most raised" },
            { value: "name", label: "Name (A–Z)" },
          ]}
        />
      </div>
      <ul key={sort} className="pane-in my-4 grid md:grid-cols-2 gap-5">
        {ordered.map((row) => (
          <li className="card space-y-3" key={row.id}>
            {row.content}
          </li>
        ))}
      </ul>
    </>
  );
}
