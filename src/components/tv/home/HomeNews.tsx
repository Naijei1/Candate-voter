import Link from "next/link";
import { dayLabel } from "@/lib/format";
import { section } from "@/lib/tv/nav";
import { newsFeed, type FeedItem } from "@/lib/tv/news";
import { ExtLink } from "../ExtLink";
import { SectionLead } from "./SectionLead";

function level(item: FeedItem): string {
  return item.races.length > 0 ? "Federal" : item.kindLabel;
}

function Meta({ item }: { item: FeedItem }) {
  return (
    <span className="text-[14px] text-(--text-muted)">
      {item.source} · {dayLabel(item.date)}
      {item.races.length ? ` · ${item.races.map((race) => race.short).join(", ")}` : ` · ${level(item)}`}
    </span>
  );
}

export async function HomeNews() {
  const items = await newsFeed();
  const lead = items.find((item) => item.image) ?? items[0];
  const rest = items.filter((item) => item !== lead).slice(0, 6);
  const sources = [...new Set(items.map((item) => item.source))];
  return (
    <section className="hs [@media(max-width:760px)]:[padding:var(--sec-gap)_0] [&_+_.hs]:[border-top:0] [&:nth-of-type(odd)]:[background:none] hs-news [@media(min-width:900px)]:[&_.sl-h]:max-w-[none] relative py-[96px]" id="news" aria-labelledby="h-news">
      <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
        <SectionLead id="h-news" title="News and candidate statements" more={{ href: section("news").href, label: "Open the News Feed" }}>
          Statements from their offices and Kentucky reporting on the races. Each headline opens the original.
        </SectionLead>
        {!lead ? (
          <p className="none text-(--ink-2) italic">No stories in our feed right now.</p>
        ) : (
          <div className="nl grid grid-cols-[minmax(0,_5fr)_minmax(0,_7fr)] gap-[40px] [align-items:start] [@media(max-width:900px)]:grid-cols-[1fr] [@media(max-width:900px)]:gap-[24px]">
            <ExtLink className="nl-lead [&_img]:w-full [&_img]:h-auto [&_img]:[aspect-ratio:16_/_9] [&_img]:object-cover [&_img]:rounded-[12px] [&_img]:[background:var(--surface)] [&_.nl-t]:[font:700_24px/1.25_var(--serif)] [&:hover_.nl-t]:underline [margin-block:0] grid gap-[12px] text-(--text) no-underline" href={lead.url}>
              {lead.image ? <img src={lead.image.url} alt="" loading="lazy" decoding="async" width={640} height={360} /> : null}
              <span className="nl-t">{lead.title}</span>
              <Meta item={lead} />
            </ExtLink>
            <ul className="nl-list [&_a:hover_.nl-t]:underline [&_li]:[border-bottom:1px_solid_var(--border)] [&_li]:max-w-[none] [&_a]:grid [&_a]:gap-[4px] [&_a]:[padding:14px_0] [&_a]:min-h-[44px] [&_a]:text-(--text) [&_a]:no-underline [&_.nl-t]:[font:600_18px/1.35_var(--sans)] [&_a]:[margin-block:0] [border-top:1px_solid_var(--border)]" role="list">
              {rest.map((item) => (
                <li key={item.url}>
                  <ExtLink href={item.url}><span className="nl-t">{item.title}</span><Meta item={item} /></ExtLink>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="src-line [&_a]:text-(--text-muted) text-[16px] text-(--text-muted) mt-[20px]">
          {sources.length ? `From the public feeds of ${sources.join(" and ")}. ` : null}
          <Link href="/sources">All sources</Link>
        </p>
      </div>
    </section>
  );
}
