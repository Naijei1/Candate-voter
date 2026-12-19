import { TextLink } from "@/components/ui/TextLink";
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
    <section className="hs hs-news relative py-[96px]" id="news" aria-labelledby="h-news">
      <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
        <SectionLead id="h-news" title="News and candidate statements" more={{ href: section("news").href, label: "Open the News Feed" }}>
          Statements from their offices and Kentucky reporting on the races. Each headline opens the original.
        </SectionLead>
        {!lead ? (
          <p className="none text-(--ink-2) italic">No stories in our feed right now.</p>
        ) : (
          <div className="nl grid grid-cols-[minmax(0,_5fr)_minmax(0,_7fr)] gap-[40px] [align-items:start]">
            <ExtLink className="nl-lead [margin-block:0] grid gap-[12px] text-(--text) no-underline" href={lead.url}>
              {lead.image ? <img src={lead.image.url} alt="" loading="lazy" decoding="async" width={640} height={360} /> : null}
              <span className="nl-t">{lead.title}</span>
              <Meta item={lead} />
            </ExtLink>
            <ul className="nl-list [border-top:1px_solid_var(--border)]" role="list">
              {rest.map((item) => (
                <li key={item.url}>
                  <ExtLink href={item.url}><span className="nl-t">{item.title}</span><Meta item={item} /></ExtLink>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="src-line text-[16px] text-(--text-muted) mt-[20px]">
          {sources.length ? `From the public feeds of ${sources.join(" and ")}. ` : null}
          <TextLink href="/sources">All sources</TextLink>
        </p>
      </div>
    </section>
  );
}
