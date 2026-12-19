"use client";
import { useState, useMemo, useEffect } from "react";
import type { FeedItem, FeedLean, FeedLevel } from "./view";
import type { Place } from "./device";
export type FeedRace = { raceId: string; title: string; district: number | null; };
export type FeedCard = FeedItem & { lean: FeedLean; level: FeedLevel; districtPage: boolean; };
const emptyFilters = { mine: false, level: "", lean: "", source: "", topic: "", race: "", query: "", more: false };
export function useNews(items: FeedCard[], races: FeedRace[], topics: ReadonlyArray<{ id: string; label: string }>, place: Place | null) {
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
  return { mine, level, lean, source, topic, race, query, more, update, myRaces, sources, used, chooseRace, reset, filtered, headlines, shown, pages, extra };
}
