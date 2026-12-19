import { Button } from "@/components/ui";
import { buildMetadata } from "@/lib/seo";
import { Crumbs } from "@/components/ui/Guide";
import { HomeCompare } from "@/components/tv/home/HomeCompare";
import { Icon } from "@/components/ui/Icon";
import { section } from "@/lib/tv/nav";

export const metadata = buildMetadata("Compare", "/compare");

export default function ComparePage() {
  return (
    <div className="page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px] hub [&_.hs]:pt-[24px] [&_.ab]:[margin-inline:0]">
      <div className={wrapperClasses}>
        <Crumbs items={[{ href: "/", label: "Home" }, { label: "Compare" }]} />
        <div className="mb-[32px] text-left">
          <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Compare</h1>
          <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">Pick a race and any two candidates. Each issue shows what both said, with the source for every line.</p>
        </div>
      </div>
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

const wrapperClasses = [
  "wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto]",
  "[max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]",
  "[&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0",
].join(" ");
