"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { dayLabel } from "@/lib/format";
import type { FeedItem, FeedLean, FeedLevel } from "@/lib/tv/news";
import { ExtLink } from "../ExtLink";
import { Icon } from "../Icon";
import { usePlace } from "./Yours";

export type FeedRace = { raceId: string; title: string; district: number | null };
export type FeedCard = FeedItem & { lean: FeedLean; level: FeedLevel; districtPage: boolean };

const LEVELS: Array<{ id: FeedLevel; label: string }> = [
  { id: "federal", label: "Federal" },
  { id: "state", label: "State" },
  { id: "local", label: "Local" },
];

const LEANS = [
  { id: "liberal", label: "Liberal" },
  { id: "conservative", label: "Conservative" },
] as const;

function Card({ item }: { item: FeedCard }) {
  const levelLabel = LEVELS.find((level) => level.id === item.level)?.label;
  return (
    <li className={`nf-card${item.image ? " has-img" : ""}`}>
      <ExtLink className="nf-a" href={item.url}>
        {item.image ? <img className="nf-img" src={item.image.url} alt="" loading="lazy" decoding="async" width={640} height={360} /> : null}
        <span className="nb-t">{item.title}</span>
      </ExtLink>
      <p className="nf-m">
        <time className="num" dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source} · {item.kindLabel}
        {levelLabel ? ` · ${levelLabel}` : ""}
      </p>
      <p className="nf-f">
        <span className={`lean ${item.lean.side}`}>{item.lean.label}</span>
        {item.races.map((race) => (
          <Link key={race.raceId} className="nf-r" href={`/races/${race.raceId}`}>
            {race.short}
          </Link>
        ))}
      </p>
    </li>
  );
}

/** The full News Feed: photo cards with level, lean, source, topic, race and search filters. Choices stay in the page. */
export function NewsFeed({ items, topics, races }: { items: FeedCard[]; topics: ReadonlyArray<{ id: string; label: string }>; races: FeedRace[] }) {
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
    <button className="nf-place" type="button" aria-pressed={mine} onClick={() => setMine(!mine)}>
      <Icon name="pin" size="sm" />
      My races
    </button>
  ) : (
    <Link className="nf-place" href="/ballot">
      <Icon name="pin" size="sm" />
      Set my county
    </Link>
  );

  return (
    <div className="nf">
      <div className="nf-bar" role="group" aria-label="Filter news">
        <div className="nf-tool">
          <label className="nf-search">
            <span className="sr">Search headlines</span>
            <input id={`${base}-q`} className="input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search headlines" autoComplete="off" />
          </label>
          <label className="nf-pick">
            <span>Level</span>
            <select value={level} onChange={(event) => setLevel(event.target.value as FeedLevel | "")}>
              <option value="">All</option>
              {LEVELS.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.label} · {headlines.filter((item) => item.level === row.id).length}
                </option>
              ))}
            </select>
          </label>
          <label className="nf-pick">
            <span>Lean</span>
            <select value={lean} onChange={(event) => setLean(event.target.value as "" | "liberal" | "conservative")}>
              <option value="">All</option>
              {LEANS.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.label} · {headlines.filter((item) => item.lean.side === row.id).length}
                </option>
              ))}
            </select>
          </label>
          <button className={`nf-more${extra ? " on" : ""}`} type="button" aria-expanded={more} aria-controls={`${base}-more`} onClick={() => setMore((open) => !open)}>
            Filters{extra ? ` · ${extra}` : ""}
          </button>
        </div>
        <div className="nf-panel" id={`${base}-more`} hidden={!more}>
            <div className="field">
              <label htmlFor={`${base}-r`}>Race</label>
              <select id={`${base}-r`} className="input" value={race} onChange={(event) => chooseRace(event.target.value)}>
                <option value="">All races</option>
                {races.map((row) => (
                  <option key={row.raceId} value={row.raceId}>
                    {row.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`${base}-s`}>Source</label>
              <select id={`${base}-s`} className="input" value={source} onChange={(event) => setSource(event.target.value)}>
                <option value="">All sources</option>
                {sources.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            {used.length ? (
              <div className="field">
                <label htmlFor={`${base}-t`}>Topic</label>
                <select id={`${base}-t`} className="input" value={topic} onChange={(event) => setTopic(event.target.value)}>
                  <option value="">All topics</option>
                  {used.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
        </div>
      </div>

      <p className="nf-count" aria-live="polite">
        <span>
          {shown.length} {shown.length === 1 ? "story" : "stories"}
        </span>
        {placeControl}
        {filtered ? (
          <button className="linkbtn" type="button" onClick={reset}>
            Clear filters
          </button>
        ) : null}
      </p>

      {shown.length ? (
        <ul className="nf-g" role="list">
          {shown.map((item) => (
            <Card key={item.url} item={item} />
          ))}
        </ul>
      ) : pages.length ? null : (
        <div className="empty">
          <p className="empty-t">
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
                <b className="next-k">Coming next</b> {level === "local" ? "County and city news." : "Statehouse news."}
              </>
            ) : null}
          </p>
        </div>
      )}

      {pages.length ? (
        <section className="nf-old" aria-labelledby={`${base}-old`}>
          <h2 id={`${base}-old`}>Earlier district pages</h2>
          <p>These House office pages are named only for a county. The link stays here, under the headlines.</p>
          <ul>
            {pages.map((item) => (
              <li key={item.url}>
                <ExtLink href={item.url}>{item.title}</ExtLink>
                <span>
                  <time className="num" dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
