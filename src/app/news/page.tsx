import { PageShell, SourceFooter } from "@/components/layout"; import { Empty, TextLink } from "@/components/ui"; import { pageMeta, newsDirectory, stateConfig } from "@/lib/model";
import { NewsFeed, type FeedCard } from "@/components/tv/client/NewsFeed"; import { NewsSources, StatePick } from "@/components/tv/RaceCard";
import { NEWS_TOPICS, feedLean, feedLevel, isDistrictPage, newsFeed, allRaces } from "@/lib/view";
export const metadata = pageMeta({ title: "News", path: "/news" });
export const revalidate = 3600;
export default async function NewsPage() { const state = stateConfig(); const items: FeedCard[] = (await newsFeed({ visible: false })).map((item) => ({ ...item, lean: feedLean(item), level: feedLevel(item), districtPage: isDistrictPage(item.title) }));
  const races = allRaces().map((race) => ({ raceId: race.raceId, title: race.title, district: race.office === "house" ? Number(race.district) : null })); const directory = newsDirectory(state.code);
  return (<PageShell title="News" crumbs={[{ label: "News" }]} actions={<p className="inline-flex items-center gap-2"><span aria-hidden="true" />Checked every hour</p>} lede={<>Kentucky race reporting and statements from officials. Pick another state to see its news sources.</>}>
      <StatePick to="news" label="News sources in another state" id="state-pick-news" />
      {items.length ? (<NewsFeed items={items} topics={NEWS_TOPICS} races={races} />) : (<Empty title="No news in our records yet." />)} {directory ? <NewsSources directory={directory} /> : null}
      <SourceFooter>Headlines link to the original story. We never copy article text or give it to the AI Tool. <TextLink href="/sources">All sources</TextLink></SourceFooter></PageShell>); }
