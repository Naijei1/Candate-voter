import { stateRows } from "../StateExplorer";
import { isStateCode, stateConfig } from "@/lib/states";
import { ZipFinder } from "../client/home/Locate";
import { electionMapData, zipRaceIndex } from "@/lib/tv/home";
import { ElectionMap } from "../client/home/ElectionMap";
import { UsGeoMap } from "../UsGeoMap";
import { SectionLead } from "./SectionLead";

export function HomeMap() {
  const state = stateConfig();
  const states = stateRows().map((row) => ({ ...row, houseDistricts: isStateCode(row.code) ? stateConfig(row.code).houseDistricts : undefined }));
  return (
    <section className="hs [@media(max-width:760px)]:[padding:var(--sec-gap)_0] [&_+_.hs]:[border-top:0] [&:nth-of-type(odd)]:[background:none] hs-map [&_.sl-p]:max-w-[62ch] [&_.zipf]:max-w-[620px] [&_.zipf]:[margin:20px_auto_32px] [&_.zipf-f]:[margin-inline:auto] relative py-[96px]" id="start-here" aria-labelledby="h-map">
      <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0" id="map">
        <SectionLead id="h-map" title="Start here">Enter your ZIP code, or pick any state on the map.</SectionLead>
        <ZipFinder cycle={state.cycle} races={zipRaceIndex(state)} />
        <ElectionMap data={electionMapData(state)} states={states} usMap={<UsGeoMap states={states} zoomable idBase="home-map" label="United States map. Select any state to zoom in." />} />
      </div>
    </section>
  );
}
