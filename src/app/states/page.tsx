import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { pageMeta } from "@/lib/core/meta";
import { ExtLink } from "@/components/tv/ExtLink";
import { StateExplorer } from "@/components/tv/StateExplorer";
import { fullGuideStates } from "@/lib/states";

export const metadata = pageMeta({ title: "Explore by state", path: "/states" });

export default function StatesPage() {
  const covered = fullGuideStates().map((state) => state.name);
  return (
    <>
      <PageShell nested
      crumbs={[{ href: "/", label: "Home" }, { label: "Explore by state" }]}
      title="Explore by state"
    >
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">All 50 states: members of Congress, FEC filings for Senate and House races, local offices and news. {covered.join(" and ")} also has the full ballot guide.</p>
        <StateExplorer
          id="statelist"
          big
          note={
            <SourceFooter>
              Source:{" "}
              <ExtLink className="xl" href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" icon>
                U.S. Census Bureau, state boundaries
              </ExtLink>
            </SourceFooter>
          }
        />
      </PageShell>
    </>
  );
}
