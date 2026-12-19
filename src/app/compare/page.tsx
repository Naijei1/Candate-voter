import { pageMeta } from "@/lib/core/meta";
import { Button } from "@/components/ui";
import { PageShell, wrapperClasses } from "@/components/page/PageShell";
import { HomeCompare } from "@/components/tv/home/HomeCompare";
import { Icon } from "@/components/ui/Icon";
import { section } from "@/lib/tv/nav";

export const metadata = pageMeta({ title: "Compare", path: "/compare" });

export default function ComparePage() {
  return (
    <div className="page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px] hub [&_.hs]:pt-[24px] [&_.ab]:[margin-inline:0]">
      <PageShell
        nested
        title="Compare"
        crumbs={[{ href: "/", label: "Home" }, { label: "Compare" }]}
        headerClassName="mb-[32px] text-left"
        lede="Pick a race and any two candidates. Each issue shows what both said, with the source for every line."
      />
      <HomeCompare lead={false} />
      <div className={wrapperClasses}>
        <p className="flex flex-wrap gap-[12px] mt-[40px] [justify-content:flex-start]">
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
