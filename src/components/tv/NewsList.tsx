import { dayLabel } from "@/lib/format";
import type { FeedItem } from "@/lib/tv/news";
import { NewsImg } from "./client/NewsImg";
import { ExtLink } from "./ExtLink";

function NewsRow({ item, images = false }: { item: FeedItem; images?: boolean }) {
  return (
    <li className="nitem flex gap-[20px] [padding:20px_0] [border-bottom:1px_solid_var(--line)] items-start" data-cats={item.cats.join(" ")} data-races={item.races.map((race) => race.raceId).join(" ")} data-kind={item.kind}>
      <time className="nd" dateTime={item.date}>{dayLabel(item.date)}</time>
      <div className="nb min-w-0 flex-col items-start grid gap-[16px]">
        <span className="nchips flex flex-wrap gap-3 items-center">
          <span className={`ntype inline-block text-[14px] font-bold rounded-ui [border-left:0] [padding:3px_12px] [background:rgb(var(--fg-rgb)_/_8%)] text-(--text) ${item.kind}`}>{item.kindLabel}</span>
          {item.races.length > 0 ? <span className="nrel-t text-[14px] text-(--ink-2)">{item.races.map((race) => race.short).join(", ")}</span> : null}
        </span>
        <ExtLink className="nt [font:700_18px/1.2_var(--serif)] text-(--ink) no-underline [overflow-wrap:anywhere]" href={item.url} icon>{item.title}</ExtLink>
        <p className="nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2)"><span>{item.source}</span></p>
      </div>
      {images && item.image ? <NewsImg src={item.image.url} /> : null}
    </li>
  );
}

export function NewsList({ items, big, images }: { items: FeedItem[]; big?: boolean; images?: boolean }) {
  return (
    <ul className={big ? "news [border-top:1px_solid_var(--line)] big" : "news [border-top:1px_solid_var(--line)]"}>
      {items.map((item) => (
        <NewsRow key={item.url} item={item} images={images} />
      ))}
    </ul>
  );
}
