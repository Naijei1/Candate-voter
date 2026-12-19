"use client";
import { Chip, Button, Input, Select } from "@/components/ui";

import Link from "next/link";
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
    <li className={`nf-card flex flex-col [border-radius:var(--r)] overflow-hidden [background:var(--surface)] [border:0] min-w-0 [&:hover]:[border-color:rgb(var(--fg-rgb)_/_45%)] items-stretch gap-[10px] h-full max-w-[none] [padding:0_0_16px] [box-shadow:none] text-left [&:not(.has-img)]:flex [&:not(.has-img)]:flex-col [&:not(.has-img)]:h-full [&:not(.has-img)]:pt-[18px] [&:not(.has-img)]:[border-left:4px_solid_#3C5AA6] [&:not(.has-img)_.nb-t]:text-[24px] [&:not(.has-img)_.nf-m]:mt-[auto] [&:not(.has-img)_.nf-f]:mt-0 [&:hover]:[background:var(--surface-raised)] [&_.nf-a]:flex [&_.nf-a]:flex-col [&_.nf-a]:items-stretch [&_.nf-a]:justify-start [&_.nf-a]:gap-[12px] [&_.nf-a]:w-full [&_.nf-a]:min-h-[44px] [&_.nf-a]:text-(--text) [&_.nf-a]:text-left [&_.nf-a]:no-underline [&_.nf-a:hover_.nb-t]:underline [&_.nf-a:hover_.nb-t]:[text-underline-offset:3px] [&_.nb-t]:block [&_.nb-t]:w-full [&_.nb-t]:m-0 [&_.nb-t]:p-0 [&_.nb-t]:[overflow:visible] [&_.nb-t]:text-left [&_.nb-t]:[white-space:normal] [&_.nb-t]:[overflow-wrap:break-word] [&_.nb-t]:[font:700_18px/1.3_var(--serif)] [&_.nb-t]:text-(--cream) [&_.nb-t]:[-webkit-line-clamp:unset] [&_.nb-t]:[line-clamp:unset] [&_.nf-m]:m-0 [&_.nf-m]:p-0 [&_.nf-m]:max-w-[none] [&_.nf-m]:text-left [&_.nf-f]:m-0 [&_.nf-f]:p-0 [&_.nf-f]:max-w-[none] [&_.nf-f]:text-left [&_.nf-m]:text-[14px] [&_.nf-m]:leading-[1.45] [&_.nf-m]:text-(--text-muted) [&_.nf-f]:min-h-0 [@media(max-width:760px)]:[&_.nf-m]:text-[16px] [@media(max-width:760px)]:[&_.lean]:text-[16px] [@media(max-width:760px)]:[&_.nf-r]:text-[16px] [@media(max-width:760px)]:[&_.nb-t]:text-[20px] [&_.nb-t]:[padding-inline:16px] [&_.nf-m]:[padding-inline:16px] [&_.nf-f]:[padding-inline:16px] [&_.nf-f]:mt-[auto] ${item.image ? "has-img" : ""}`}>
      <ExtLink className="nf-a [&:hover_.nb-t]:underline [&:focus-visible]:[outline-offset:-3px] flex flex-col items-stretch justify-start gap-[12px] w-full min-h-[44px] text-(--text) text-left no-underline [&_>_.nf-img]:[align-self:stretch] [&_>_.nf-img]:w-full [&_>_.nb-t]:[align-self:stretch] [&_>_.nb-t]:w-full text-(--text) no-underline flex flex-col [align-items:stretch] [justify-content:flex-start] min-h-[44px] text-left" href={item.url}>
        {item.image ? <img className="nf-img w-full max-w-[100%] h-[auto] [aspect-ratio:16_/_9] object-cover [border-radius:var(--r)_var(--r)_0_0] [background:var(--surface-raised)]" src={item.image.url} alt="" loading="lazy" decoding="async" width={640} height={360} /> : null}
        <span className="nb-t [display:-webkit-box] [-webkit-line-clamp:3] [-webkit-box-orient:vertical] overflow-hidden [padding:14px_16px_4px] [font:700_16px/1.3_var(--sans)]">{item.title}</span>
      </ExtLink>
      <p className="nf-m [padding:0_16px] text-[14px] text-(--text-muted)">
        <time className="num tabular-nums" dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source} · {item.kindLabel}
        {levelLabel ? ` · ${levelLabel}` : ""}
      </p>
      <p className="nf-f [padding:10px_16px_14px] flex flex-wrap items-center [justify-content:flex-start] [gap:0_16px] mt-auto">
        <span className={`lean inline-flex items-center min-h-[24px] p-0 rounded-none [font:700_14px/1.2_var(--sans)] tracking-[.02em] [border:0] text-(--text-muted) [background:none] [&.liberal]:text-(--text-muted) [&.liberal]:[border-color:var(--chip-border)] [&.liberal]:[background:none] [&.conservative]:text-(--text-muted) [&.conservative]:[border-color:var(--chip-border)] [&.conservative]:[background:none] font-semibold [&.liberal]:[border:0] [&.liberal]:p-0 [&.liberal]:rounded-none [&.liberal]:font-semibold [&.conservative]:[border:0] [&.conservative]:p-0 [&.conservative]:rounded-none [&.conservative]:font-semibold [&.official]:[background:none] [&.official]:[border:0] [&.official]:p-0 [&.official]:rounded-none [&.official]:text-(--text-muted) [&.official]:font-semibold ${item.lean.side}`}>{item.lean.label}</span>
        {item.races.map((race) => (
          <Link key={race.raceId} className="nf-r flex-wrap [gap:8px_12px] mt-[4px] [&_select]:min-h-[44px] [@media(min-width:1001px)]:flex-col [@media(min-width:1001px)]:items-stretch inline-flex items-center min-h-[44px] p-0 rounded-none [border:0] text-(--link) text-[14px] font-semibold underline [&:hover]:[border-color:#fff] [@media(pointer:coarse)]:min-h-[44px] [background:none] [a&]:min-h-[44px] [a&]:inline-flex [a&]:items-center [a&]:p-0 [a&]:[border:0] [a&]:rounded-none [a&]:[background:none] [a&]:text-(--link) [a&]:underline [a&]:text-[14px] [margin-block:0]" href={`/races/${race.raceId}`}>
            {race.short}
          </Link>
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
    <Chip className={nfPlaceClasses} active={mine} onClick={() => setMine(!mine)}>
      <Icon name="pin" size="sm" />
      My races
    </Chip>
  ) : (
    <Chip className={nfPlaceClasses} href="/ballot">
      <Icon name="pin" size="sm" />
      Set my county
    </Chip>
  );

  return (
    <div className="nf mt-[28px]">
      <div className="nf-bar grid gap-[12px] [padding:0_0_12px] rounded-none [background:none] [border:0] [&_>_.chips]:items-center [&_.chip]:min-h-[44px] [&_.chip[aria-pressed='true']]:[background:#fff] [&_.chip[aria-pressed='true']]:[color:#1B1E22] [&_.chip[aria-pressed='true']]:[border-color:#fff] [&_.chip[aria-pressed='true']_.ct]:[color:inherit] [&_.chip[aria-pressed='true']_.ct]:font-bold [border-bottom:1px_solid_var(--border)]" role="group" aria-label="Filter news">
        <div className="nf-tool [@media(max-width:720px)]:grid [@media(max-width:720px)]:grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)_auto] [@media(max-width:720px)]:gap-[8px] flex items-center gap-[8px]">
          <Input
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
          <Select
            label="Level"
            value={level}
            onChange={(value) => setLevel(value as FeedLevel | "")}
            options={[{ value: "", label: "All" }, ...LEVELS.map((row) => ({ value: row.id, label: `${row.label} · ${headlines.filter((item) => item.level === row.id).length}` }))]}
          />
          <Select
            label="Lean"
            value={lean}
            onChange={(value) => setLean(value as "" | "liberal" | "conservative")}
            options={[{ value: "", label: "All" }, ...LEANS.map((row) => ({ value: row.id, label: `${row.label} · ${headlines.filter((item) => item.lean.side === row.id).length}` }))]}
          />
          <Button
            className={`nf-more flex-none min-h-[44px] [padding:0_16px] [border:1px_solid_var(--border-strong)] [border-radius:var(--r)] [background:var(--surface)] text-(--text) [font:600_16px/1.2_var(--sans)] cursor-pointer whitespace-nowrap [&[aria-expanded='true']]:[background:var(--accent)] [&[aria-expanded='true']]:[border-color:var(--accent)] [&[aria-expanded='true']]:text-(--on-accent) [&.on]:[background:var(--accent)] [&.on]:[border-color:var(--accent)] [&.on]:text-(--on-accent) [@media(max-width:360px)]:[padding:0_10px] ${extra ? "on" : ""}`}
            type="button"
            aria-expanded={more}
            aria-controls={`${base}-more`}
            onClick={() => setMore((open) => !open)}
          >
            Filters{extra ? ` · ${extra}` : ""}
          </Button>
        </div>
        <div className="nf-panel [&_.field]:min-w-0 [&_label]:text-[14px] [&_label]:font-semibold [&_label]:text-(--text-muted) [@media(max-width:720px)]:grid-cols-[1fr] grid grid-cols-[repeat(3,_minmax(0,_1fr))] [gap:12px_16px]" id={`${base}-more`} hidden={!more}>
          <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
            <Select
              label="Race"
              id={`${base}-r`}
              value={race}
              onChange={(value) => chooseRace(value)}
              options={[{ value: "", label: "All races" }, ...races.map((row) => ({ value: row.raceId, label: row.title }))]}
            />
          </div>
          <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
            <Select
              label="Source"
              id={`${base}-s`}
              value={source}
              onChange={(value) => setSource(value)}
              options={[{ value: "", label: "All sources" }, ...sources.map((name) => ({ value: name, label: name }))]}
            />
          </div>
          {used.length ? (
            <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
              <Select
                label="Topic"
                id={`${base}-t`}
                value={topic}
                onChange={(value) => setTopic(value)}
                options={[{ value: "", label: "All topics" }, ...used.map((row) => ({ value: row.id, label: row.label }))]}
              />
            </div>
          ) : null}
        </div>
      </div>

      <p className="nf-count [@media(max-width:760px)]:[margin:8px_0_12px] flex items-center gap-[16px] text-(--text-muted) text-[16px] [margin:12px_0_16px]" aria-live="polite">
        <span>
          {shown.length} {shown.length === 1 ? "story" : "stories"}
        </span>
        {placeControl}
        {filtered ? (
          <Button variant="ghost" size="sm" type="button" onClick={reset}>
            Clear filters
          </Button>
        ) : null}
      </p>

      {shown.length ? (
        <ul className="nf-g [@media(max-width:1240px)]:grid-cols-[repeat(3,_minmax(0,_1fr))] [@media(max-width:900px)]:grid-cols-[repeat(2,_minmax(0,_1fr))] [@media(max-width:600px)]:grid-cols-[minmax(0,_1fr)] grid grid-cols-[repeat(3,_minmax(0,_1fr))] gap-[20px] items-stretch [border:0] [@media(max-width:1000px)]:grid-cols-[repeat(2,_minmax(0,_1fr))] [@media(max-width:640px)]:grid-cols-[minmax(0,_1fr)] [@media(max-width:640px)]:gap-[16px] grid grid-cols-[repeat(4,_minmax(0,_1fr))] gap-[18px]" role="list">
          {shown.map((item) => (
            <Card key={item.url} item={item} />
          ))}
        </ul>
      ) : pages.length ? null : (
        <div className="empty">
          <p className="empty-t [font:700_22px/1.2_var(--serif)]">
            {lean === "conservative"
              ? "No conservative outlet offers headlines we may show yet."
              : level === "state" || level === "local"
                ? `No ${level} stories in our feed yet.`
                : "No stories match these filters."}
          </p>
          <p>
            {lean === "conservative" ? (
              <>
                Read them on their own sites in <a href="#sources">the source list</a>.
              </>
            ) : level === "state" || level === "local" ? (
              <>
                <b className="[font:700_14px/1.4_var(--sans)] text-(--accent-t) [text-transform:none]">Coming next</b> {level === "local" ? "County and city news." : "Statehouse news."}
              </>
            ) : null}
          </p>
        </div>
      )}

      {pages.length ? (
        <section className="nf-old [&_h2]:[font:700_22px/1.2_var(--serif)] [&_h2]:text-(--cream) [&_>_p]:mt-[8px] [&_>_p]:text-(--text-muted) [&_>_p]:max-w-[62ch] [&_ul]:mt-[12px] [&_ul]:[border-top:1px_solid_var(--border)] [&_li]:flex [&_li]:flex-wrap [&_li]:items-baseline [&_li]:justify-between [&_li]:[gap:4px_24px] [&_li]:[border-bottom:1px_solid_var(--border)] [&_a]:inline-flex [&_a]:items-center [&_a]:min-h-[44px] [&_a]:font-semibold [&_li_>_span]:text-(--text-muted) [&_li_>_span]:text-[14px] [@media(max-width:760px)]:[&_li_>_span]:text-[16px] mt-[48px]" aria-labelledby={`${base}-old`}>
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

const nfPlaceClasses = [
  "nf-place inline-flex items-center gap-[6px] min-h-[44px] [margin:0_4px_0_0] [padding:0_2px_0_0] [border:0]",
  "[border-bottom:3px_solid_transparent] [background:none] text-(--link) [font:600_16px/1.2_var(--sans)] text-left",
  "no-underline cursor-pointer [a&]:text-(--link) [a&]:no-underline [&:hover]:text-(--text)",
  "[&[aria-pressed='true']]:text-(--text) [&[aria-pressed='true']]:[border-bottom-color:var(--accent-t)]",
].join(" ");
