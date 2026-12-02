import Link from "next/link";
import { dayLabel } from "@/lib/format";
import { eyebrow, section } from "@/lib/tv/nav";
import { newsFeed, type FeedItem } from "@/lib/tv/news";
import { MotionGroup } from "../client/home/Motion";
import { ExtLink } from "../ExtLink";
import { Icon } from "../Icon";
import { SectionLead } from "./SectionLead";

function level(item: FeedItem): string {
  return item.races.length > 0 ? "Federal" : item.kindLabel;
}

function Big({ item }: { item: FeedItem }) {
  return (
    <ExtLink className="nb-card" href={item.url}>
      <span className={`nb-img${item.image ? "" : " none"}`}>
        {item.image ? <img src={item.image.url} alt="" loading="lazy" decoding="async" width={320} height={180} /> : <Icon name={item.kind === "stmt" ? "building" : "news"} size="lg" />}
        <span className="nb-lv">{level(item)}</span>
        <span className="nb-src">{item.source}</span>
      </span>
      <span className="nb-t">{item.title}</span>
      <span className="nb-m">
        {dayLabel(item.date)}
        {item.races.length ? ` · ${item.races.map((race) => race.short).join(", ")}` : " · Kentucky"}
      </span>
    </ExtLink>
  );
}

function Small({ item }: { item: FeedItem }) {
  return (
    <ExtLink className="nb-sm" href={item.url}>
      <span className="nb-lv">{level(item)}</span>
      <span className="nb-t">{item.title}</span>
    </ExtLink>
  );
}

/** One row of cards, drawn twice so the loop has no seam. The copy is hidden from screen readers and the keyboard. */
function Row({ items, dir, render }: { items: FeedItem[]; dir: "l" | "r"; render: (item: FeedItem) => React.ReactNode }) {
  const list = (copy: boolean) => (
    <ul className="belt-set" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>
      {items.map((item) => (
        <li key={item.url}>{render(item)}</li>
      ))}
    </ul>
  );
  return (
    <div className={`belt ${dir}`} style={{ ["--n" as string]: items.length }}>
      <div className="belt-track">
        {list(false)}
        {list(true)}
      </div>
    </div>
  );
}

/** Section 4: reporting and official statements on two belts moving in opposite directions. */
export async function HomeNews() {
  const items = await newsFeed();
  const pictures = [...items.filter((item) => item.image), ...items.filter((item) => !item.image)].slice(0, 10);
  const rest = items.filter((item) => !pictures.includes(item));
  const lower = (rest.length >= 4 ? rest : items).slice(0, 10);
  const sources = [...new Set(items.map((item) => item.source))];
  return (
    <section className="hs hs-news" id="news" aria-labelledby="h-news">
      <div className="wrap">
        <SectionLead id="h-news" eyebrow={eyebrow("news")} title="The candidates’ own voice." accent="Always moving." more={{ href: section("news").href, label: "Open the News Feed" }}>
          Statements from their offices and Kentucky reporting on the races. Each card opens the original.
        </SectionLead>
      </div>
      {items.length === 0 ? (
        <div className="wrap">
          <p className="none">No stories in our feed right now.</p>
        </div>
      ) : (
        <MotionGroup label="news" className="nb">
          <Row items={pictures} dir="l" render={(item) => <Big item={item} />} />
          <Row items={lower} dir="r" render={(item) => <Small item={item} />} />
        </MotionGroup>
      )}
      <div className="wrap">
        <p className="src-line">
          {sources.length ? `From the public feeds of ${sources.join(" and ")}. ` : null}
          <Link href="/sources">All sources</Link>
        </p>
      </div>
    </section>
  );
}
