"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { dayLabel } from "@/lib/format";
import type { FeedItem, FeedLean, FeedLevel } from "@/lib/tv/news";
import { ExtLink } from "../ExtLink";
import { Icon } from "../Icon";
import { usePlace } from "./Yours";

export type FeedRace = { raceId: string; title: string; district: number | null };
export type FeedCard = FeedItem & { lean: FeedLean; level: FeedLevel };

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
  return (
    <li className="nf-card">
      <ExtLink className="nf-a" href={item.url}>
        <span className={`nb-img${item.image ? "" : " none"}`}>
          {item.image ? <img src={item.image.url} alt="" loading="lazy" decoding="async" width={320} height={180} /> : <Icon name={item.kind === "stmt" ? "building" : "news"} size="lg" />}
          <span className="nb-lv">{LEVELS.find((level) => level.id === item.level)?.label}</span>
          <span className="nb-src">{item.kindLabel}</span>
        </span>
        <span className="nb-t">{item.title}</span>
      </ExtLink>
      <p className="nf-m">
        <time dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source}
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

/** The full News Feed: picture cards with level, lean, source, topic, race and search filters. Choices stay in the page. */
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

  useEffect(() => {
    const wanted = new URLSearchParams(location.search).get("race") ?? "";
    if (races.some((row) => row.raceId === wanted)) setRace(wanted);
  }, [races]);

  const myRaces = useMemo(() => {
    if (!place?.d.length) return null;
    return races.filter((row) => row.district == null || place.d.includes(row.district)).map((row) => row.raceId);
  }, [place, races]);

  const sources = useMemo(() => [...new Set(items.map((item) => item.source))], [items]);
  const used = topics.filter((row) => items.some((item) => item.cats.includes(row.id)));
  const words = query.trim().toLowerCase();

  const shown = items.filter((item) => {
    const ids = item.races.map((row) => row.raceId);
    if (mine && myRaces && ids.length && !ids.some((id) => myRaces.includes(id))) return false;
    if (level && item.level !== level) return false;
    if (lean && item.lean.side !== lean) return false;
    if (source && item.source !== source) return false;
    if (topic && !item.cats.includes(topic)) return false;
    if (race && !ids.includes(race)) return false;
    if (words && !`${item.title} ${item.source}`.toLowerCase().includes(words)) return false;
    return true;
  });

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
  };

  const filtered = mine || level || lean || source || topic || race || words;

  return (
    <div className="nf">
      <div className="nf-bar" role="group" aria-label="Filter news">
        <div className="chips">
          {myRaces ? (
            <button className="chip" type="button" aria-pressed={mine} onClick={() => setMine(!mine)}>
              <Icon name="pin" size="sm" />
              My races
            </button>
          ) : (
            <Link className="chip" href="/ballot">
              <Icon name="pin" size="sm" />
              Set my county
            </Link>
          )}
          <span className="nf-sep" aria-hidden="true" />
          <span className="nf-l" id={`${base}-lv`}>
            Level
          </span>
          <span className="chips" role="group" aria-labelledby={`${base}-lv`}>
            <button className="chip" type="button" aria-pressed={level === ""} onClick={() => setLevel("")}>
              All
            </button>
            {LEVELS.map((row) => (
              <button key={row.id} className="chip" type="button" aria-pressed={level === row.id} onClick={() => setLevel(level === row.id ? "" : row.id)}>
                {row.label} <span className="ct">{items.filter((item) => item.level === row.id).length}</span>
              </button>
            ))}
          </span>
          <span className="nf-sep" aria-hidden="true" />
          <span className="nf-l" id={`${base}-ln`}>
            Lean
          </span>
          <span className="chips" role="group" aria-labelledby={`${base}-ln`}>
            <button className="chip" type="button" aria-pressed={lean === ""} onClick={() => setLean("")}>
              All
            </button>
            {LEANS.map((row) => (
              <button key={row.id} className="chip" type="button" aria-pressed={lean === row.id} onClick={() => setLean(lean === row.id ? "" : row.id)}>
                {row.label} <span className="ct">{items.filter((item) => item.lean.side === row.id).length}</span>
              </button>
            ))}
          </span>
        </div>
        <div className="nf-sel">
          <div className="field">
            <label htmlFor={`${base}-q`}>Search headlines</label>
            <input id={`${base}-q`} className="input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or word" autoComplete="off" />
          </div>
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
        {shown.length} {shown.length === 1 ? "story" : "stories"}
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
      ) : (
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
                <span className="soon">Coming next</span> {level === "local" ? "County and city news." : "Statehouse news."}
              </>
            ) : null}
          </p>
        </div>
      )}
    </div>
  );
}
