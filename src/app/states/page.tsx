import { PageShell, SourceFooter } from "@/components/layout"; import { pageMeta } from "@/lib/model"; import { ExtLink } from "@/components/tv/ExtLink";
import { StateExplorer } from "@/components/tv/RaceCard";
export const metadata = pageMeta({ title: "Explore by state", path: "/states" });
export default function StatesPage() { return (<> <PageShell nested crumbs={[{ label: "Explore by state" }]} title="Explore by state" >
        <p className="lede">All 50 states: members of Congress, FEC filings for Senate and House races, local offices and news.</p>
        <StateExplorer id="statelist" big note={ <SourceFooter source><ExtLink href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html" icon>U.S. Census Bureau, state boundaries</ExtLink></SourceFooter> } /></PageShell> </>); }
