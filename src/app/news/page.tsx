import type { Metadata } from "next";
import Link from "next/link";
import { Crumbs } from "@/components/tv/bits";
import { NewsFeed, type FeedCard } from "@/components/tv/client/NewsFeed";
import { NewsSources } from "@/components/tv/NewsSources";
import { StatePick } from "@/components/tv/StatePick";
import { newsDirectory } from "@/lib/news/sources";
import { stateConfig } from "@/lib/states";
import { NEWS_TOPICS, feedLean, feedLevel, isDistrictPage, newsFeed } from "@/lib/tv/news";
import { allRaces } from "@/lib/tv/people";

export const metadata: Metadata = { alternates: { canonical: "/news" }, title: "News" };
export const revalidate = 3600;

export default async function NewsPage() {
  const state = stateConfig();
  const items: FeedCard[] = (await newsFeed()).map((item) => ({ ...item, lean: feedLean(item), level: feedLevel(item), districtPage: isDistrictPage(item.title) }));
  const races = allRaces().map((race) => ({ raceId: race.raceId, title: race.title, district: race.office === "house" ? Number(race.district) : null }));
  const directory = newsDirectory(state.code);
  return (
    <div className="wrap page-root">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "News" }]} />
      <div className="nf-head">
        <h1 className="t-h1 pt">News</h1>
        <p className="nf-live">
          <span className="dot" aria-hidden="true" />
          Checked every hour
        </p>
      </div>
      <p className="lede">Statements from the candidates’ offices and {state.name} reporting on the races. Each headline opens the original.</p>
      {items.length ? (
        <NewsFeed items={items} topics={NEWS_TOPICS} races={races} />
      ) : (
        <div className="empty">
          <p className="empty-t">No news in our records yet.</p>
        </div>
      )}
      {directory ? <NewsSources directory={directory} /> : null}
      <StatePick to="news" label="News sources in another state" />
      <p className="src">
        Headlines link to the original story. We never copy article text or give it to the AI Tool. <Link href="/sources">All sources</Link>
      </p>
    </div>
  );
}
