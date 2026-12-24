import { PageShell, SourceFooter } from "@/components/layout"; import { pageMeta } from "@/lib/model"; import { SourceText } from "@/components/tv/SourceText";
import { StateExplorer } from "@/components/tv/RaceCard";
export const metadata = pageMeta({ title: "Explore by state", path: "/states" });
export default function StatesPage() { return (<> <PageShell nested crumbs={[{ label: "Explore by state" }]} title="Explore by state" >
        <p className="lede">All 50 states: members of Congress, FEC filings for Senate and House races, local offices and news.</p>
        <StateExplorer id="statelist" big note={ <SourceFooter source><SourceText href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html">U.S. Census Bureau, state boundaries</SourceText></SourceFooter> } /></PageShell> </>); }
