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
    <span className="nl-m">
      {item.source} · {dayLabel(item.date)}
      {item.races.length ? ` · ${item.races.map((race) => race.short).join(", ")}` : ` · ${level(item)}`}
    </span>
  );
}

/** Section 4: the lead story with its picture, then a ruled list of the latest headlines. Each opens the original. */
export async function HomeNews() {
  const items = await newsFeed();
  const lead = items.find((item) => item.image) ?? items[0];
  const rest = items.filter((item) => item !== lead).slice(0, 6);
  const sources = [...new Set(items.map((item) => item.source))];
  return (
    <section className="hs hs-news" id="news" aria-labelledby="h-news">
      <div className="wrap">
        <SectionLead id="h-news" title="News and candidate statements" more={{ href: section("news").href, label: "Open the News Feed" }}>
          Statements from their offices and Kentucky reporting on the races. Each headline opens the original.
        </SectionLead>
        {!lead ? (
          <p className="none">No stories in our feed right now.</p>
        ) : (
          <div className="nl">
            <ExtLink className="nl-lead" href={lead.url}>
              {lead.image ? <img src={lead.image.url} alt="" loading="lazy" decoding="async" width={640} height={360} /> : null}
              <span className="nl-t">{lead.title}</span>
              <Meta item={lead} />
            </ExtLink>
            <ul className="nl-list" role="list">
              {rest.map((item) => (
                <li key={item.url}>
                  <ExtLink href={item.url}>
                    <span className="nl-t">{item.title}</span>
                    <Meta item={item} />
                  </ExtLink>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="src-line">
          {sources.length ? `From the public feeds of ${sources.join(" and ")}. ` : null}
          <Link href="/sources">All sources</Link>
        </p>
      </div>
    </section>
  );
}
