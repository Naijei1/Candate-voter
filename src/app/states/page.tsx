import type { Metadata } from "next";
import { Crumbs } from "@/components/tv/bits";
import { ExtLink } from "@/components/tv/ExtLink";
import { StateExplorer } from "@/components/tv/StateExplorer";
import { fullGuideStates } from "@/lib/states";

export const metadata: Metadata = { alternates: { canonical: "/states" }, title: "Explore by state" };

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
