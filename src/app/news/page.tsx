import { PageShell, SourceFooter } from "@/components/layout";
import { Empty, TextLink } from "@/components/ui";
import { pageMeta } from "@/lib/model";
import { NewsFeed, type FeedCard } from "@/components/tv/client/NewsFeed";
import { StateMap } from "@/components/tv/NationalRaces";
import { NEWS_TOPICS, feedLean, feedLevel, isDistrictPage, newsFeed } from "@/lib/view";

export const metadata = pageMeta({ title: "News", path: "/news" });
export const revalidate = 3600;
export default async function NewsPage() {
  const items: FeedCard[] = (await newsFeed({ visible: false })).map((item) => ({ ...item, lean: feedLean(item), level: feedLevel(item), districtPage: isDistrictPage(item.title) }));
  return (
    <PageShell title="News" crumbs={[{ label: "News" }]} lede={<>Headlines from the sources connected so far. Choose a state to see its news sites.</>}>
      <StateMap id="state-pick-news" label="News sites by state" to={["news"]} compact />
      {items.length ? <NewsFeed items={items} topics={NEWS_TOPICS} races={[]} /> : <Empty title="No news in our records yet." />}
      <SourceFooter>Headlines are shown as text. We never copy article text or give it to the AI Tool. <TextLink href="/sources">All sources</TextLink></SourceFooter>
    </PageShell>
  );
}
