import { stateRows } from "../StateExplorer";
import { stateConfig } from "@/lib/states";
import { electionMapData } from "@/lib/tv/home";
import { eyebrow, section } from "@/lib/tv/nav";
import { ElectionMap } from "../client/home/ElectionMap";
import { UsGeoMap } from "../UsGeoMap";
import { SectionLead } from "./SectionLead";

/** Section 2: the U.S. map of real state outlines that zooms into Kentucky, with Federal, State Officers and Local views. */
export function HomeMap() {
  const state = stateConfig();
  const states = stateRows();
  return (
    <section className="hs hs-map" id="map" aria-labelledby="h-map">
      <div className="wrap">
        <SectionLead id="h-map" eyebrow={eyebrow("map")} title="Find your races, state by state." more={{ href: section("map").href, label: `Open the ${state.name} map` }}>
          Pick any state on the map. {state.name} has the full ballot guide and zooms in; every other state opens its members of Congress, FEC filings and local offices.
        </SectionLead>
        <ElectionMap data={electionMapData(state)} states={states} usMap={<UsGeoMap states={states} zoomable idBase="home-map" label={`United States map. ${state.name} zooms in; every other state opens its page.`} />} />
      </div>
    </section>
  );
}
