import { PageShell, SourceFooter } from "@/components/layout";
import { TextLink } from "@/components/ui";
import { pageMeta } from "@/lib/model";
import { StatePick } from "@/components/tv/RaceCard";
import { StateDirectory } from "@/components/tv/NationalRaces";

export const metadata = pageMeta({ title: "News", path: "/news" });
export const revalidate = 3600;
export default function NewsPage() {
  return (
    <PageShell title="News" crumbs={[{ label: "News" }]} lede={<>Pick a state to see its news sites.</>}>
      <StatePick to="news" label="News sources in another state" id="state-pick-news" />
      <StateDirectory />
      <SourceFooter>Headlines link to the original story. We never copy article text or give it to the AI Tool. <TextLink href="/sources">All sources</TextLink></SourceFooter>
    </PageShell>
  );
}
