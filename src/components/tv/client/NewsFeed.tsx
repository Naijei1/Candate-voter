"use client";
import { TextLink } from "@/components/ui/TextLink"; import { FilterBar, FilterSelect } from "@/components/page/FilterBar"; import { EmptyState } from "@/components/page/EmptyState";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react"; import { dayLabel } from "@/lib/format"; import { type FeedItem, FeedLean, FeedLevel } from "@/lib/tv/view";
import { ExtLink } from "@/components/tv/ExtLink"; import { Icon } from "@/components/ui/Icon"; import { usePlace } from "@/components/tv/client/Follow";
export type FeedRace = { raceId: string; title: string; district: number | null; };
export type FeedCard = FeedItem & { lean: FeedLean; level: FeedLevel; districtPage: boolean; };
const LEVELS: Array<{ id: FeedLevel; label: string; }> = [ { id: "federal", label: "Federal" }, { id: "state", label: "State" }, { id: "local", label: "Local" }, ];
const LEANS = [ { id: "liberal", label: "Liberal" }, { id: "conservative", label: "Conservative" }, ] as const;
function Card({ item }: { item: FeedCard; }) { const levelLabel = LEVELS.find((level) => level.id === item.level)?.label; return (<li className="story min-w-0 self-start">
      <ExtLink className="flex flex-col items-stretch justify-start gap-3 w-full min-h-11 text-left no-underline" href={item.url}>
        {item.image?.url ? <NewsImg key={item.image.url} src={item.image.url} wide /> : null}
        <span className="block px-4 py-3 text-lg font-semibold">{item.title}</span> </ExtLink>
      <p className="px-4 muted"><time className="num tabular-nums" dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source} · {item.kindLabel}{levelLabel ? ` · ${levelLabel}` : ""}</p>
      <p className="p-3 flex flex-wrap items-center gap-3"> <span className="ui-badge">{item.lean.label}</span>
        {item.races.map((race) => (<TextLink key={race.raceId} href={`/races/${race.raceId}`}>{race.short}</TextLink>))}</p></li>); }
const emptyFilters = { mine: false, level: "", lean: "", source: "", topic: "", race: "", query: "", more: false };
export function NewsFeed({ items, topics, races }: { items: FeedCard[]; topics: ReadonlyArray<{ id: string; label: string; }>; races: FeedRace[]; }) { const base = useId().replace(/:/g, ""); const place = usePlace();
  const [filters, setFilters] = useState(emptyFilters); const { mine, level, lean, source, topic, race, query, more } = filters;
  const update = (values: Partial<typeof filters>) => setFilters(current => ({ ...current, ...values })); useEffect(() => { const race = new URLSearchParams(location.search).get("race");
    if (race && races.some(row => row.raceId === race)) setFilters(current => ({ ...current, race, more: true })); }, [races]);
  const myRaces = useMemo(() => { if (!place?.d.length) return null; return races.filter((row) => row.district == null || place.d.includes(row.district)).map((row) => row.raceId); }, [place, races]);
  const sources = useMemo(() => [...new Set(items.map((item) => item.source))], [items]); const used = topics.filter((row) => items.some((item) => item.cats.includes(row.id))); const words = query.trim().toLowerCase();
  const chooseRace = (value: string) => { update({ race: value }); const url = new URL(location.href); if (value) url.searchParams.set("race", value); else url.searchParams.delete("race");
    history.replaceState(history.state, "", url); }; const reset = () => { setFilters(emptyFilters); chooseRace(""); }; const filtered = mine || level || lean || source || topic || race || words;
  const headlines = items.filter((item) => !item.districtPage); const passes = (item: FeedCard) => { const ids = item.races.map((row) => row.raceId);
    if (mine && myRaces && ids.length && !ids.some((id) => myRaces.includes(id))) return false; if (level && item.level !== level) return false; if (lean && item.lean.side !== lean) return false;
    if (source && item.source !== source) return false; if (topic && !item.cats.includes(topic)) return false; if (race && !ids.includes(race)) return false;
    if (words && !`${item.title} ${item.source}`.toLowerCase().includes(words)) return false; return true; }; const shown = headlines.filter(passes); const pages = items.filter((item) => item.districtPage && passes(item));
  const extra = [race, source, topic].filter(Boolean).length;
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
      {shown.length ? (<ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="list">{shown.map((item) => (<Card key={item.url} item={item} />))}</ul>) : pages.length ? null : (<EmptyState title={lean === "conservative" ? "No conservative outlet offers headlines we may show yet." : level === "state" || level === "local" ? `No ${level} stories in our feed yet.` : "No stories match these filters."}>
          <p>
            {lean === "conservative" ? (<>Read them on their own sites in <TextLink href="#sources">the source list</TextLink>.</>) : level === "state" || level === "local" ? (<><b className="font-semibold">Coming next</b> {level === "local" ? "County and city news." : "Statehouse news."}</>) : null}</p>
        </EmptyState>)} {pages.length ? (<section className="mt-12" aria-labelledby={`${base}-old`}> <h2 id={`${base}-old`}>Earlier district pages</h2>
          <p>These House office pages are named only for a county. The link stays here, under the headlines.</p>
          <ul className="ruled-l">{pages.map((item) => (<li key={item.url}><ExtLink href={item.url}>{item.title}</ExtLink><span className="block muted"><time className="num tabular-nums" dateTime={item.date}>{dayLabel(item.date)}</time> · {item.source}</span></li>))}</ul>
        </section>) : null}</div>); }
export function NewsImg({ src, wide }: { src: string; wide?: boolean }) { const [failed, setFailed] = useState(false); if (failed) return null;
  return (<img className={wide ? "w-full aspect-video object-cover" : "w-40 h-27 object-cover flex-none ml-auto rounded-card"} src={src} alt="" loading="lazy" decoding="async" width={wide ? 640 : 160} height={wide ? 360 : 107} ref={(img) => { if (img?.complete && img.naturalWidth === 0) setFailed(true); }} onError={() => setFailed(true)}
    />); }
export function SourceFilter({ children }: { children: ReactNode }) { return <div onInput={({ currentTarget: root, target }) => { if (!(target instanceof HTMLInputElement) || target.type !== "search") return;
    const q = target.value.trim().toLowerCase(); root.querySelectorAll<HTMLElement>("[data-s]").forEach(row => { row.hidden = !(row.dataset.s ?? "").includes(q); });
    root.querySelectorAll<HTMLElement>("[data-sgroup]").forEach(group => { group.hidden = !group.querySelector("[data-s]:not([hidden])"); }); }}>{children}</div>; }
