import { PageShell } from "@/components/page/PageShell";
import { EmptyState } from "@/components/page/EmptyState";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import Link from "next/link";
import { NewsFeed, type FeedCard } from "@/components/tv/client/NewsFeed";
import { NewsSources } from "@/components/tv/NewsSources";
import { StatePick } from "@/components/tv/StatePick";
import { newsDirectory } from "@/lib/news/sources";
import { stateConfig } from "@/lib/states";
import { NEWS_TOPICS, feedLean, feedLevel, isDistrictPage, newsFeed } from "@/lib/tv/news";
import { allRaces } from "@/lib/tv/people";

export const metadata = pageMeta({ title: "News", path: "/news" });
export const revalidate = 3600;

export default async function NewsPage() {
  const state = stateConfig();
  const items: FeedCard[] = (await newsFeed()).map((item) => ({ ...item, lean: feedLean(item), level: feedLevel(item), districtPage: isDistrictPage(item.title) }));
  const races = allRaces().map((race) => ({ raceId: race.raceId, title: race.title, district: race.office === "house" ? Number(race.district) : null }));
  const directory = newsDirectory(state.code);
  return (
    <PageShell
      title="News"
      crumbs={[{ href: "/", label: "Home" }, { label: "News" }]}
      actions={<p className="nf-live [&_.dot]:w-[8px] [&_.dot]:h-[8px] [&_.dot]:rounded-[50%] [&_.dot]:[background:var(--accent)] [&_.dot]:[box-shadow:0_0_0_2px_var(--bg)] inline-flex items-center gap-[8px] [font:600_16px/1_var(--sans)] text-(--text)">
          <span className="dot" aria-hidden="true" />
          Checked every hour
        </p>}
      lede={<>Statements from the candidates’ offices and {state.name} reporting on the races. Each headline opens the original.</>}
    >
      {items.length ? (
        <NewsFeed items={items} topics={NEWS_TOPICS} races={races} />
      ) : (
        <EmptyState title="No news in our records yet." />
      )}
      {directory ? <NewsSources directory={directory} /> : null}
      <StatePick to="news" label="News sources in another state" />
      <SourceFooter>
        Headlines link to the original story. We never copy article text or give it to the AI Tool. <Link href="/sources">All sources</Link>
      </SourceFooter>
    </PageShell>
  );
}
