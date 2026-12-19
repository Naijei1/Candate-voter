import { buildMetadata } from "@/lib/seo";
import { Crumbs } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { StateExplorer } from "@/components/tv/StateExplorer";
import { fullGuideStates } from "@/lib/states";

export const metadata = buildMetadata("Explore by state", "/states");

export default function StatesPage() {
  const covered = fullGuideStates().map((state) => state.name);
  return (
    <>
      <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
        <Crumbs items={[{ href: "/", label: "Home" }, { label: "Explore by state" }]} />
        <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Explore by state</h1>
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">All 50 states: members of Congress, FEC filings for Senate and House races, local offices and news. {covered.join(" and ")} also has the full ballot guide.</p>
        <StateExplorer
          id="statelist"
          big
          note={
            <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
              Source:{" "}
              <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" icon>
                U.S. Census Bureau, state boundaries
              </ExtLink>
            </p>
          }
        />
      </div>
    </>
  );
}
