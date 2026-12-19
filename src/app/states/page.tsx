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
      <div className="wrap">
        <Crumbs items={[{ href: "/", label: "Home" }, { label: "Explore by state" }]} />
        <h1 className="t-h1 pt">Explore by state</h1>
        <p className="lede">All 50 states: members of Congress, FEC filings for Senate and House races, local offices and news. {covered.join(" and ")} also has the full ballot guide.</p>
        <StateExplorer
          id="statelist"
          big
          note={
            <p className="src">
              Source:{" "}
              <ExtLink className="xl" href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" icon>
                U.S. Census Bureau, state boundaries
              </ExtLink>
            </p>
          }
        />
      </div>
    </>
  );
}
