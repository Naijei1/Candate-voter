import type { ReactNode } from "react";
import { TextLink } from "@/components/ui";
import { dayLabel } from "@/lib/model";
import { feedLean, type FeedItem } from "@/lib/view";

function RaceLinks({ item }: { item: FeedItem }) {
  if (!item.races.length) return null;
  return <span className="nb-links">{item.races.map((race) => <TextLink className="tap" key={race.raceId} href={`/races/${race.raceId}`}>See {race.short}</TextLink>)}</span>;
}

export function NewsBelt({ items, dir, label, render }: { items: FeedItem[]; dir: "l" | "r"; label: string; render: (item: FeedItem) => ReactNode }) {
  return <div className={`belt ${dir} overflow-hidden`} style={{ ["--n" as string]: items.length }} tabIndex={0} role="region" aria-label={label}>
    <div className="belt-track flex w-max">{[false, true].map(copy => <ul key={String(copy)} className="belt-set flex gap-4 pr-4" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>
      {items.map(item => <li key={item.url}>{render(item)}</li>)}</ul>)}</div></div>;
}
export function BigCard({ item }: { item: FeedItem }) {
  return <div className="nb-card">{item.image ? <img className="nb-img" src={item.image.url} alt="" loading="lazy" decoding="async" width={300} height={169} /> : null}<span className="nb-top"><span className="nb-lv">{item.kindLabel}</span><span className="nb-src">{item.source}</span></span>
    <span className="nb-t">{item.title}</span><span className="nb-m">{dayLabel(item.date)} · {feedLean(item).label}{item.races.length ? ` · ${item.races.map(r => r.short).join(", ")}` : ""}</span><RaceLinks item={item} /></div>;
}
export function SmallCard({ item }: { item: FeedItem }) {
  return <div className="nb-sm"><span className="nb-lv">{item.kindLabel}</span><span className="nb-copy"><span className="nb-t">{item.title}</span><span className="nb-m">{item.source} · {dayLabel(item.date)}</span><RaceLinks item={item} /></span></div>;
}
