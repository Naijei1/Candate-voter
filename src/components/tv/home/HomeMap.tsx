import { stateRows } from "../StateExplorer";
import { STATE_TILES } from "@/lib/geo/state-tiles";
import { stateConfig } from "@/lib/states";
import { electionMapData } from "@/lib/tv/home";
import { eyebrow, section } from "@/lib/tv/nav";
import { ElectionMap } from "../client/home/ElectionMap";
import { SectionLead } from "./SectionLead";

/** Section 2: the U.S. tile map that zooms into Kentucky, with Federal, State Officers and Local views. */
export function HomeMap() {
  const state = stateConfig();
  const tiles = stateRows()
    .map((row) => ({ ...row, row: STATE_TILES[row.code][0], col: STATE_TILES[row.code][1] }))
    .sort((a, b) => a.row - b.row || a.col - b.col);
  return (
    <section className="hs hs-map" id="map" aria-labelledby="h-map">
      <div className="wrap">
        <SectionLead id="h-map" eyebrow={eyebrow("map")} title="Find your races, state by state." more={{ href: section("map").href, label: `Open the ${state.name} map` }}>
          Pick a state to zoom in. {state.name} is live; other states show district outlines for now.
        </SectionLead>
        <ElectionMap data={electionMapData(state)} tiles={tiles} />
      </div>
    </section>
  );
}
