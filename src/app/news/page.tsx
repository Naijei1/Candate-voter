import { PageShell, SourceFooter } from "@/components/layout";
import { Empty, TextLink } from "@/components/ui";
import { pageMeta } from "@/lib/model";
import { NewsFeed, type FeedCard } from "@/components/tv/client/NewsFeed";
import { StatePick } from "@/components/tv/RaceCard";
import { StateDirectory } from "@/components/tv/NationalRaces";
import { NEWS_TOPICS, feedLean, feedLevel, isDistrictPage, newsFeed } from "@/lib/view";

export const metadata = pageMeta({ title: "News", path: "/news" });
export const revalidate = 3600;
export default async function NewsPage() {
  const items: FeedCard[] = (await newsFeed({ visible: false })).map((item) => ({ ...item, lean: feedLean(item), level: feedLevel(item), districtPage: isDistrictPage(item.title) }));
  return (
    <PageShell title="News" crumbs={[{ label: "News" }]} lede={<>Headlines from the sources connected so far. Pick a state to see its news sites.</>}>
      <StatePick to="news" label="News sources in another state" id="state-pick-news" />
      {items.length ? <NewsFeed items={items} topics={NEWS_TOPICS} races={[]} /> : <Empty title="No news in our records yet." />}
      <StateDirectory to="news" />
      <SourceFooter>Headlines link to the original story. We never copy article text or give it to the AI Tool. <TextLink href="/sources">All sources</TextLink></SourceFooter>
    </PageShell>
  );
}
