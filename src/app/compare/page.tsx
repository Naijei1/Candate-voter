import { Button } from "@/components/ui";
import { buildMetadata } from "@/lib/seo";
import { Crumbs } from "@/components/ui/Guide";
import { HomeCompare } from "@/components/tv/home/HomeCompare";
import { Icon } from "@/components/ui/Icon";
import { section } from "@/lib/tv/nav";

export const metadata = buildMetadata("Compare", "/compare");

export default function ComparePage() {
  return (
    <div className="page-root hub">
      <div className="wrap">
        <Crumbs items={[{ href: "/", label: "Home" }, { label: "Compare" }]} />
        <div className="hub-h">
          <h1 className="t-h1 pt">Compare</h1>
          <p className="lede">Pick a race and any two candidates. Each issue shows what both said, with the source for every line.</p>
        </div>
      </div>
      <HomeCompare lead={false} />
      <div className="wrap">
        <p className="hub-more">
          <Button variant="ghost" size="sm" href={section("races").href}>
            Races to Watch
            <Icon name="arrow" size="sm" />
          </Button>
          <Button variant="ghost" size="sm" href={section("ask").href}>
            Ask the AI Tool how they differ
            <Icon name="arrow" size="sm" />
          </Button>
        </p>
      </div>
    </div>
  );
}
