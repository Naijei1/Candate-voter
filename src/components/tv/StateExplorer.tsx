import { stateOptions } from "@/lib/data/states";
import { US_POSTALS } from "@/lib/geo/us-states";
import { fullGuideStates, isStateCode } from "@/lib/states";
import { StateFinder, type StateRow } from "./client/StateFinder";
import { UsGeoMapControls } from "./client/UsGeoMapControls";
import { UsGeoMap } from "./UsGeoMap";

export function stateRows(): StateRow[] {
  const covered = new Set<string>(fullGuideStates().map((state) => state.code));
  const rows = stateOptions()
    .filter((option) => US_POSTALS.has(option.postal) && isStateCode(option.postal))
    .map((option) => ({
      code: option.postal,
      name: option.name,
      href: `/states/${option.postal.toLowerCase()}`,
      covered: covered.has(option.postal),
    }));
  return [...rows.filter((row) => row.covered), ...rows.filter((row) => !row.covered)];
}

export function StatesMap({ rows }: { rows: StateRow[] }) {
  return (
    <div className="tmap">
      <UsGeoMapControls>
        <UsGeoMap states={rows} idBase="states-map" label="United States map. Each state opens its page." />
      </UsGeoMapControls>
    </div>
  );
}

export function StateExplorer({ id, big, note }: { id: string; big?: boolean; note?: React.ReactNode }) {
  const rows = stateRows();
  const finder = (
    <div>
      <StateFinder id={id} rows={rows} />
      {note}
    </div>
  );
  return (
    <div className={big ? "explore-g big" : "explore-g"}>
      {big ? finder : null}
      <div>
        <StatesMap rows={rows} />
        <div className="legend">
          <span>
            <i className="sw live" />
            Full ballot guide
          </span>
          <span>
            <i className="sw" />
            Members of Congress, FEC filings and local offices
          </span>
        </div>
      </div>
      {big ? null : finder}
    </div>
  );
}
