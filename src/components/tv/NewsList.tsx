import { dayLabel } from "@/lib/format";
import type { FeedItem } from "@/lib/tv/news";
import { NewsImg } from "./client/NewsImg";
import { ExtLink } from "./ExtLink";

export function NewsRow({ item, images = false }: { item: FeedItem; images?: boolean }) {
  return (
    <li className="nitem" data-cats={item.cats.join(" ")} data-races={item.races.map((race) => race.raceId).join(" ")} data-kind={item.kind}>
      <time className="nd" dateTime={item.date}>
        {dayLabel(item.date)}
      </time>
      <div className="nb">
        <span className="nchips">
          <span className={`ntype ${item.kind}`}>{item.kindLabel}</span>
          {item.races.length > 0 ? <span className="nrel-t">{item.races.map((race) => race.short).join(", ")}</span> : null}
        </span>
        <ExtLink className="nt" href={item.url} icon>
          {item.title}
        </ExtLink>
        <p className="nm">
          <span>{item.source}</span>
        </p>
      </div>
      {images && item.image ? <NewsImg src={item.image.url} /> : null}
    </li>
  );
}

export function NewsList({ items, big, images }: { items: FeedItem[]; big?: boolean; images?: boolean }) {
  return (
    <ul className={big ? "news big" : "news"}>
      {items.map((item) => (
        <NewsRow key={item.url} item={item} images={images} />
      ))}
    </ul>
  );
}
