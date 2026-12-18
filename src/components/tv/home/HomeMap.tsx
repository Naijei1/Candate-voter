import { stateRows } from "../StateExplorer";
import { isStateCode, stateConfig } from "@/lib/states";
import { electionMapData } from "@/lib/tv/home";
import { ElectionMap } from "../client/home/ElectionMap";
import { UsGeoMap } from "../UsGeoMap";
import { SectionLead } from "./SectionLead";

export function HomeMap() {
  const state = stateConfig();
  const states = stateRows().map((row) => ({ ...row, houseDistricts: isStateCode(row.code) ? stateConfig(row.code).houseDistricts : undefined }));
  return (
    <section className="hs hs-map" id="map" aria-labelledby="h-map">
      <div className="wrap">
        <SectionLead id="h-map" title="Find your races by state">
          Pick a state to zoom into its U.S. House districts. {state.name} also has a full ballot guide.
        </SectionLead>
        <ElectionMap data={electionMapData(state)} states={states} usMap={<UsGeoMap states={states} zoomable idBase="home-map" label="United States map. Select any state to zoom in." />} />
      </div>
    </section>
  );
}
