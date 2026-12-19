"use client";
import { TextLink } from "@/components/ui/TextLink";
import { FilterBar, FilterSelect } from "@/components/page/FilterBar";
import { EmptyState } from "@/components/page/EmptyState";

import { useEffect, useId, useMemo, useState } from "react";
import { dayLabel } from "@/lib/format";
import type { FeedItem, FeedLean, FeedLevel } from "@/lib/tv/news";
import { ExtLink } from "../ExtLink";
import { Icon } from "@/components/ui/Icon";
import { usePlace } from "./Yours";

export type FeedRace = { raceId: string; title: string; district: number | null; };
export type FeedCard = FeedItem & { lean: FeedLean; level: FeedLevel; districtPage: boolean; };

const LEVELS: Array<{ id: FeedLevel; label: string; }> = [
  { id: "federal", label: "Federal" },
  { id: "state", label: "State" },
  { id: "local", label: "Local" },
];

const LEANS = [
  { id: "liberal", label: "Liberal" },
  { id: "conservative", label: "Conservative" },
] as const;

function Card({ item }: { item: FeedCard; }) {
  const levelLabel = LEVELS.find((level) => level.id === item.level)?.label;
  return (
    <li className={`nf-card flex flex-col [border-radius:var(--r)] overflow-hidden [background:var(--surface)] [border:0] min-w-0 items-stretch gap-[10px] h-full max-w-[none] [padding:0_0_16px] [box-shadow:none] text-left ${item.image ? "has-img" : ""}`}>
      <ExtLink className="nf-a flex flex-col items-stretch justify-start gap-[12px] w-full min-h-[44px] text-(--text) text-left no-underline text-(--text) no-underline flex flex-col [align-items:stretch] [justify-content:flex-start] min-h-[44px] text-left" href={item.url}>
        {item.image ? <img className="nf-img w-full max-w-[100%] h-[auto] [aspect-ratio:16_/_9] object-cover [border-radius:var(--r)_var(--r)_0_0] [background:var(--surface-raised)]" src={item.image.url} alt="" loading="lazy" decoding="async" width={640} height={360} /> : null}
        <span className="nb-t [display:-webkit-box] [-webkit-line-clamp:3] [-webkit-box-orient:vertical] overflow-hidden [padding:14px_16px_4px] [font:700_16px/1.3_var(--sans)]">{item.title}</span>
      </ExtLink>
      <p className="nf-m [padding:0_16px] text-[14px] text-(--text-muted)">
        <time className="num tabular-nums" dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source} · {item.kindLabel}
        {levelLabel ? ` · ${levelLabel}` : ""}
      </p>
      <p className="nf-f [padding:10px_16px_14px] flex flex-wrap items-center [justify-content:flex-start] [gap:0_16px] mt-auto">
        <span className={`lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] font-semibold ${item.lean.side}`}>{item.lean.label}</span>
        {item.races.map((race) => (
          <TextLink key={race.raceId} href={`/races/${race.raceId}`}>
            {race.short}
          </TextLink>
        ))}
      </p>
    </li>
  );
}

export function NewsFeed({ items, topics, races }: { items: FeedCard[]; topics: ReadonlyArray<{ id: string; label: string; }>; races: FeedRace[]; }) {
  const base = useId().replace(/:/g, "");
  const place = usePlace();
  const [mine, setMine] = useState(false);
  const [level, setLevel] = useState<FeedLevel | "">("");
  const [lean, setLean] = useState<"" | "liberal" | "conservative">("");
  const [source, setSource] = useState("");
  const [topic, setTopic] = useState("");
  const [race, setRace] = useState("");
  const [query, setQuery] = useState("");
  const [more, setMore] = useState(false);

  useEffect(() => {
    const wanted = new URLSearchParams(location.search).get("race") ?? "";
    if (races.some((row) => row.raceId === wanted)) {
      setRace(wanted);
      setMore(true);
    }
  }, [races]);

  const myRaces = useMemo(() => {
    if (!place?.d.length) return null;
    return races.filter((row) => row.district == null || place.d.includes(row.district)).map((row) => row.raceId);
  }, [place, races]);

  const sources = useMemo(() => [...new Set(items.map((item) => item.source))], [items]);
  const used = topics.filter((row) => items.some((item) => item.cats.includes(row.id)));
  const words = query.trim().toLowerCase();

  const chooseRace = (value: string) => {
    setRace(value);
    const url = new URL(location.href);
    if (value) url.searchParams.set("race", value);
    else url.searchParams.delete("race");
    history.replaceState(history.state, "", url);
  };

  const reset = () => {
    setMine(false);
    setLevel("");
    setLean("");
    setSource("");
    setTopic("");
    chooseRace("");
    setQuery("");
    setMore(false);
  };

  const filtered = mine || level || lean || source || topic || race || words;
  const headlines = items.filter((item) => !item.districtPage);
  const passes = (item: FeedCard) => {
    const ids = item.races.map((row) => row.raceId);
    if (mine && myRaces && ids.length && !ids.some((id) => myRaces.includes(id))) return false;
    if (level && item.level !== level) return false;
    if (lean && item.lean.side !== lean) return false;
    if (source && item.source !== source) return false;
    if (topic && !item.cats.includes(topic)) return false;
    if (race && !ids.includes(race)) return false;
    if (words && !`${item.title} ${item.source}`.toLowerCase().includes(words)) return false;
    return true;
  };
  const shown = headlines.filter(passes);
  const pages = items.filter((item) => item.districtPage && passes(item));
  const extra = [race, source, topic].filter(Boolean).length;

  const placeControl = myRaces ? (
    <FilterBar.Chip active={mine} onClick={() => setMine(!mine)}>
      <Icon name="pin" size="sm" />
      My races
    </FilterBar.Chip>
  ) : (
    <FilterBar.Chip href="/ballot">
      <Icon name="pin" size="sm" />
      Set my county
    </FilterBar.Chip>
  );

  return (
    <div className="nf mt-[28px]">
      <FilterBar className="nf-bar grid gap-[12px] [padding:0_0_12px] rounded-none [background:none] [border:0] [border-bottom:1px_solid_var(--border)]">
        <div className="nf-tool flex items-center gap-3">
          <FilterBar.Input
            clearable
            hideLabel
            label="Search headlines"
            id={`${base}-q`}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search headlines"
            autoComplete="off"
          />
          <FilterBar.Select
            label="Level"
            value={level}
            onChange={(value) => setLevel(value as FeedLevel | "")}
            options={[{ value: "", label: "All" }, ...LEVELS.map((row) => ({ value: row.id, label: `${row.label} · ${headlines.filter((item) => item.level === row.id).length}` }))]}
          />
          <FilterBar.Select
            label="Lean"
            value={lean}
            onChange={(value) => setLean(value as "" | "liberal" | "conservative")}
            options={[{ value: "", label: "All" }, ...LEANS.map((row) => ({ value: row.id, label: `${row.label} · ${headlines.filter((item) => item.lean.side === row.id).length}` }))]}
          />
          <FilterBar.Button
            className={`nf-more flex-none min-h-[44px] [padding:0_16px] [border:1px_solid_var(--border-strong)] [border-radius:var(--r)] [background:var(--surface)] text-(--text) [font:600_16px/1.2_var(--sans)] cursor-pointer whitespace-nowrap ${extra ? "on" : ""}`}
            type="button"
            aria-expanded={more}
            aria-controls={`${base}-more`}
            onClick={() => setMore((open) => !open)}
          >
            Filters{extra ? ` · ${extra}` : ""}
          </FilterBar.Button>
        </div>
        <div className="nf-panel grid grid-cols-[repeat(3,_minmax(0,_1fr))] [gap:12px_16px]" id={`${base}-more`} hidden={!more}>
          <FilterSelect
            label="Race"
            id={`${base}-r`}
            value={race}
            onChange={chooseRace}
            all="All races"
            options={races.map((row) => ({ value: row.raceId, label: row.title }))}
          />
          <FilterSelect
            label="Source"
            id={`${base}-s`}
            value={source}
            onChange={setSource}
            all="All sources"
            options={sources.map((name) => ({ value: name, label: name }))}
          />
          {used.length ? (
            <FilterSelect
              label="Topic"
              id={`${base}-t`}
              value={topic}
              onChange={setTopic}
              all="All topics"
              options={used.map((row) => ({ value: row.id, label: row.label }))}
            />
          ) : null}
        </div>
      </FilterBar>

      <p className="nf-count flex items-center gap-[16px] text-(--text-muted) text-[16px] [margin:12px_0_16px]" aria-live="polite">
        <span>
          {shown.length} {shown.length === 1 ? "story" : "stories"}
        </span>
        {placeControl}
        {filtered ? (
          <FilterBar.Button variant="ghost" size="sm" type="button" onClick={reset}>
            Clear filters
          </FilterBar.Button>
        ) : null}
      </p>

      {shown.length ? (
        <ul className="nf-g grid grid-cols-[repeat(3,_minmax(0,_1fr))] gap-[20px] items-stretch [border:0]" role="list">
          {shown.map((item) => (
            <Card key={item.url} item={item} />
          ))}
        </ul>
      ) : pages.length ? null : (
        <EmptyState title={lean === "conservative"
              ? "No conservative outlet offers headlines we may show yet."
              : level === "state" || level === "local"
                ? `No ${level} stories in our feed yet.`
                : "No stories match these filters."}>
          <p>
            {lean === "conservative" ? (
              <>
                Read them on their own sites in <TextLink href="#sources">the source list</TextLink>.
              </>
            ) : level === "state" || level === "local" ? (
              <>
                <b className="[font:700_14px/1.4_var(--sans)] text-(--accent-t) [text-transform:none]">Coming next</b> {level === "local" ? "County and city news." : "Statehouse news."}
              </>
            ) : null}
          </p>
        </EmptyState>
      )}

      {pages.length ? (
        <section className="nf-old mt-[48px]" aria-labelledby={`${base}-old`}>
          <h2 id={`${base}-old`}>Earlier district pages</h2>
          <p>These House office pages are named only for a county. The link stays here, under the headlines.</p>
          <ul>
            {pages.map((item) => (
              <li key={item.url}>
                <ExtLink href={item.url}>{item.title}</ExtLink>
                <span>
                  <time className="num tabular-nums" dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
