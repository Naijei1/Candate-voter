"use client";
import { EmptyState, FilterBar, FilterSelect } from "@/components/filters"; import { usePlace } from "@/components/tv/client/Follow"; import { ExtLink } from "@/components/tv/ExtLink";
import { Icon, TextLink } from "@/components/ui"; import { dayLabel } from "@/lib/client"; import { useNews, type FeedCard, type FeedRace } from "@/lib/hooks";
import type { FeedLevel } from "@/lib/view"; import { useId, type ReactNode } from "react";
export type { FeedCard, FeedRace };
const LEVELS: Array<{ id: FeedLevel; label: string; }> = [ { id: "federal", label: "Federal" }, { id: "state", label: "State" }, { id: "local", label: "Local" }, ];
const LEANS = [ { id: "liberal", label: "Liberal" }, { id: "conservative", label: "Conservative" }, ] as const;
function Card({ item }: { item: FeedCard }) {
  return <li className="story p-4 flex flex-col gap-3"><ExtLink block className="text-lg font-semibold" href={item.url}>{item.title}</ExtLink>
    <p className="muted mt-auto">{item.source} · {item.lean.label}</p></li>; }
export function NewsFeed({ items, topics, races }: { items: FeedCard[]; topics: ReadonlyArray<{ id: string; label: string; }>; races: FeedRace[]; }) { const base = useId().replace(/:/g, ""); const place = usePlace();
  const { mine, level, lean, source, topic, race, query, more, update, myRaces, sources, used, chooseRace, reset, filtered, headlines, shown, pages, extra } = useNews(items, races, topics, place);
  const placeControl = myRaces ? (<FilterBar.Chip active={mine} onClick={() => update({ mine: !mine })}><Icon name="pin" size="sm" />My races</FilterBar.Chip>) : (<FilterBar.Chip href="/ballot"><Icon name="pin" size="sm" />Set my county</FilterBar.Chip>);
  return (<div className="mt-7"> <FilterBar className="grid gap-3 p-3 rounded-none"> <div className="news-filters flex flex-wrap gap-3">
          <FilterBar.Input clearable hideLabel label="Search headlines" id={`${base}-q`} type="search" value={query} onChange={(event) => update({ query: event.target.value })} placeholder="Search headlines" autoComplete="off" />
          <FilterBar.Select label="Level" value={level} onChange={level => update({ level })} options={[{ value: "", label: "All" }, ...LEVELS.map((row) => ({ value: row.id, label: `${row.label} · ${headlines.filter((item) => item.level === row.id).length}` }))]} />
          <FilterBar.Select label="Lean" value={lean} onChange={lean => update({ lean })} options={[{ value: "", label: "All" }, ...LEANS.map((row) => ({ value: row.id, label: `${row.label} · ${headlines.filter((item) => item.lean.side === row.id).length}` }))]}/>
          <FilterBar.Button className="flex-none" type="button" aria-expanded={more} aria-controls={`${base}-more`} onClick={() => update({ more: !more })}>
            Filters{extra ? ` · ${extra}` : ""} </FilterBar.Button> </div> <div className="grid gap-4 md:grid-cols-3" id={`${base}-more`} hidden={!more}>
          <FilterSelect label="Race" id={`${base}-r`} value={race} onChange={chooseRace} all="All races" options={races.map((row) => ({ value: row.raceId, label: row.title }))} />
          <FilterSelect label="Source" id={`${base}-s`} value={source} onChange={source => update({ source })} all="All sources" options={sources.map((name) => ({ value: name, label: name }))} />
          {used.length ? (<FilterSelect label="Topic" id={`${base}-t`} value={topic} onChange={topic => update({ topic })} all="All topics" options={used.map((row) => ({ value: row.id, label: row.label }))} />) : null}</div>
      </FilterBar> <p className="flex flex-wrap items-center gap-4 muted my-4" aria-live="polite"> <span>{shown.length} {shown.length === 1 ? "story" : "stories"}</span> {placeControl}
        {filtered ? (<FilterBar.Button variant="ghost" size="sm" type="button" onClick={reset}>Clear filters</FilterBar.Button>) : null} </p>
      {shown.length ? (<ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="list">{shown.map((item) => (<Card key={item.url} item={item} />))}</ul>) : pages.length ? null : (<EmptyState title={lean === "conservative" ? "No conservative outlet offers headlines we may show yet." : level === "state" || level === "local" ? `No ${level} stories in our feed yet.` : "No stories match these filters."}><p>
            {lean === "conservative" ? (<>Read them on their own sites in <TextLink href="#sources">the source list</TextLink>.</>) : level === "state" || level === "local" ? (<><b className="font-semibold">Coming next</b> {level === "local" ? "County and city news." : "Statehouse news."}</>) : null}</p>
        </EmptyState>)} {pages.length ? (<section className="mt-12" aria-labelledby={`${base}-old`}> <h2 id={`${base}-old`}>Earlier district pages</h2>
          <p>These House office pages are named only for a county. The link stays here, under the headlines.</p>
          <ul className="ruled-l">{pages.map((item) => (<li key={item.url}><ExtLink href={item.url}>{item.title}</ExtLink><span className="block muted"><time className="num tabular-nums" dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source}</span></li>))}</ul>
        </section>) : null}</div>); }
export function SourceFilter({ children }: { children: ReactNode }) { return <div onInput={({ currentTarget: root, target }) => { if (!(target instanceof HTMLInputElement) || target.type !== "search") return;
    const q = target.value.trim().toLowerCase(); root.querySelectorAll<HTMLElement>("[data-s]").forEach(row => { row.hidden = !(row.dataset.s ?? "").includes(q); });
    root.querySelectorAll<HTMLElement>("[data-sgroup]").forEach(group => { group.hidden = !group.querySelector("[data-s]:not([hidden])"); }); }}>{children}</div>; }
