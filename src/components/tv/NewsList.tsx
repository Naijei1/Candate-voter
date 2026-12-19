import { dayLabel } from "@/lib/format";
import type { FeedItem } from "@/lib/tv/news";
import { NewsImg } from "./client/NewsImg";
import { ExtLink } from "./ExtLink";

function NewsRow({ item, images = false }: { item: FeedItem; images?: boolean }) {
  return (
    <li className="nitem flex gap-[20px] [padding:20px_0] [border-bottom:1px_solid_var(--line)] [&[hidden]]:hidden [@media(max-width:760px)]:gap-[12px] items-start [&_.nd]:text-[14px] [&_.nd]:font-semibold [&_.nd]:text-(--text-muted) [&_.nd]:tabular-nums [&_.nd]:whitespace-nowrap [@media(min-width:761px)]:[&_.nd]:text-[14px] [@media(max-width:760px)]:[&_.nd]:text-[16px]" data-cats={item.cats.join(" ")} data-races={item.races.map((race) => race.raceId).join(" ")} data-kind={item.kind}>
      <time className="nd" dateTime={item.date}>{dayLabel(item.date)}</time>
      <div className="nb min-w-0 flex-col items-start [&_.nt]:[font:600_18px/1.35_var(--sans)] grid gap-[16px] [&_>_.motion-b]:[justify-self:end] [&_>_.motion-b]:mr-[40px] [@media(max-width:760px)]:[&_>_.motion-b]:mr-[16px]">
        <span className="nchips flex flex-wrap gap-[8px] items-center">
          <span className={`ntype inline-block text-[14px] font-bold [&.rpt]:[border-left-color:var(--map-on)] [&.opinion]:[border-left-color:var(--ink-2)] rounded-[999px] [border-left:0] [padding:3px_12px] [background:rgb(var(--fg-rgb)_/_8%)] text-(--text) [&.rpt]:[border-left:0] [&.opinion]:[border-left:0] [&.stmt]:[border-left:0] [&.stmt]:[border-left-color:transparent] ${item.kind}`}>{item.kindLabel}</span>
          {item.races.length > 0 ? <span className="nrel-t [@media(max-width:760px)]:text-[16px] text-[14px] text-(--ink-2)">{item.races.map((race) => race.short).join(", ")}</span> : null}
        </span>
        <ExtLink className="nt [font:700_18px/1.2_var(--serif)] text-(--ink) no-underline [&:hover]:underline [&:hover]:text-(--link) [overflow-wrap:anywhere] [@media(max-width:760px)]:text-[18px] [&_>_.ic.xs]:ml-[6px] [&_>_.ic.xs]:[vertical-align:-2px]" href={item.url} icon>{item.title}</ExtLink>
        <p className="nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2) [&_>_span:first-child]:font-semibold [&_>_span:first-child]:text-(--text-muted) [@media(min-width:761px)]:text-[14px] [@media(max-width:760px)]:text-[16px]"><span>{item.source}</span></p>
      </div>
      {images && item.image ? <NewsImg src={item.image.url} /> : null}
    </li>
  );
}

export function NewsList({ items, big, images }: { items: FeedItem[]; big?: boolean; images?: boolean }) {
  return (
    <ul className={big ? "news [border-top:1px_solid_var(--line)] [&:not(.big)_.nt]:[font:600_16px/1.4_var(--sans)] [@media(min-width:761px)]:[&.big_.nitem]:grid [@media(min-width:761px)]:[&.big_.nitem]:grid-cols-[120px_minmax(0,_1fr)_auto] [@media(min-width:761px)]:[&.big_.nitem]:[column-gap:24px] [@media(min-width:761px)]:[&.big_.nitem]:[align-items:start] [@media(min-width:761px)]:[&.big_.nitem_.nd]:pt-[4px] [@media(min-width:761px)]:[&.big_.nimg]:w-[200px] [@media(min-width:761px)]:[&.big_.nimg]:h-[134px] [@media(min-width:761px)]:[&.big_.nimg]:m-0 [@media(min-width:761px)]:[&.big_.nimg]:[order:0] [@media(max-width:760px)]:[&.big_.nitem]:flex-wrap [@media(max-width:760px)]:[&.big_.nitem_.nd]:[flex:1_0_100%] [@media(max-width:760px)]:[&.big_.nitem_.nd]:[order:-1] [@media(max-width:760px)]:[&.big_.nb]:[flex:1_1_0] [&_li]:max-w-[none] [@media(min-width:761px)]:[&.big_.nitem:not(:has(.nimg))]:grid-cols-[120px_minmax(0,_1fr)] big" : "news [border-top:1px_solid_var(--line)] [&:not(.big)_.nt]:[font:600_16px/1.4_var(--sans)] [@media(min-width:761px)]:[&.big_.nitem]:grid [@media(min-width:761px)]:[&.big_.nitem]:grid-cols-[120px_minmax(0,_1fr)_auto] [@media(min-width:761px)]:[&.big_.nitem]:[column-gap:24px] [@media(min-width:761px)]:[&.big_.nitem]:[align-items:start] [@media(min-width:761px)]:[&.big_.nitem_.nd]:pt-[4px] [@media(min-width:761px)]:[&.big_.nimg]:w-[200px] [@media(min-width:761px)]:[&.big_.nimg]:h-[134px] [@media(min-width:761px)]:[&.big_.nimg]:m-0 [@media(min-width:761px)]:[&.big_.nimg]:[order:0] [@media(max-width:760px)]:[&.big_.nitem]:flex-wrap [@media(max-width:760px)]:[&.big_.nitem_.nd]:[flex:1_0_100%] [@media(max-width:760px)]:[&.big_.nitem_.nd]:[order:-1] [@media(max-width:760px)]:[&.big_.nb]:[flex:1_1_0] [&_li]:max-w-[none] [@media(min-width:761px)]:[&.big_.nitem:not(:has(.nimg))]:grid-cols-[120px_minmax(0,_1fr)]"}>
      {items.map((item) => (
        <NewsRow key={item.url} item={item} images={images} />
      ))}
    </ul>
  );
}
