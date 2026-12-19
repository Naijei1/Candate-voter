import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { Crumbs } from "@/components/ui/Guide";
import { NewsFeed, type FeedCard } from "@/components/tv/client/NewsFeed";
import { NewsSources } from "@/components/tv/NewsSources";
import { StatePick } from "@/components/tv/StatePick";
import { newsDirectory } from "@/lib/news/sources";
import { stateConfig } from "@/lib/states";
import { NEWS_TOPICS, feedLean, feedLevel, isDistrictPage, newsFeed } from "@/lib/tv/news";
import { allRaces } from "@/lib/tv/people";

export const metadata = buildMetadata("News", "/news");
export const revalidate = 3600;

export default async function NewsPage() {
  const state = stateConfig();
  const items: FeedCard[] = (await newsFeed()).map((item) => ({ ...item, lean: feedLean(item), level: feedLevel(item), districtPage: isDistrictPage(item.title) }));
  const races = allRaces().map((race) => ({ raceId: race.raceId, title: race.title, district: race.office === "house" ? Number(race.district) : null }));
  const directory = newsDirectory(state.code);
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]">
      <Crumbs items={[{ href: "/", label: "Home" }, { label: "News" }]} />
      <div className="flex flex-wrap items-baseline [gap:8px_20px]">
        <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">News</h1>
        <p className="nf-live [&_.dot]:w-[8px] [&_.dot]:h-[8px] [&_.dot]:rounded-[50%] [&_.dot]:[background:var(--accent)] [&_.dot]:[box-shadow:0_0_0_2px_var(--bg)] inline-flex items-center gap-[8px] [font:600_16px/1_var(--sans)] text-(--text)">
          <span className="dot" aria-hidden="true" />
          Checked every hour
        </p>
      </div>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">Statements from the candidates’ offices and {state.name} reporting on the races. Each headline opens the original.</p>
      {items.length ? (
        <NewsFeed items={items} topics={NEWS_TOPICS} races={races} />
      ) : (
        <div className="empty">
          <p className="empty-t [font:700_22px/1.2_var(--serif)]">No news in our records yet.</p>
        </div>
      )}
      {directory ? <NewsSources directory={directory} /> : null}
      <StatePick to="news" label="News sources in another state" />
      <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
        Headlines link to the original story. We never copy article text or give it to the AI Tool. <Link href="/sources">All sources</Link>
      </p>
    </div>
  );
}
