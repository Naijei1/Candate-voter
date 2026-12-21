import type { ReactNode } from "react";
import { ExtLink } from "@/components/tv/ExtLink";
import { dayLabel } from "@/lib/model";
import { feedLean, type FeedItem } from "@/lib/view";

export function NewsBelt({ items, dir, label, render }: { items: FeedItem[]; dir: "l" | "r"; label: string; render: (item: FeedItem) => ReactNode }) {
  return <div className={`belt ${dir} overflow-hidden`} style={{ ["--n" as string]: items.length }} tabIndex={0} role="region" aria-label={label}>
    <div className="belt-track flex w-max">{[false, true].map(copy => <ul key={String(copy)} className="belt-set flex gap-4 pr-4" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>
      {items.map(item => <li key={item.url}>{render(item)}</li>)}</ul>)}</div></div>;
}
export function BigCard({ item }: { item: FeedItem }) {
  return <ExtLink className="nb-card" href={item.url}>{item.image ? <img className="nb-img" src={item.image.url} alt="" loading="lazy" decoding="async" width={300} height={169} /> : null}<span className="nb-top"><span className="nb-lv">{item.kindLabel}</span><span className="nb-src">{item.source}</span></span>
    <span className="nb-t">{item.title}</span><span className="nb-m">{dayLabel(item.date)} · {feedLean(item).label}{item.races.length ? ` · ${item.races.map(r => r.short).join(", ")}` : ""}</span></ExtLink>;
}
export function SmallCard({ item }: { item: FeedItem }) {
  return <ExtLink className="nb-sm" href={item.url}><span className="nb-lv">{item.kindLabel}</span><span className="nb-t">{item.title}</span></ExtLink>;
}
