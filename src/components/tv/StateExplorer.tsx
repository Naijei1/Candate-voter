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

function StatesMap({ rows }: { rows: StateRow[] }) {
  return (
    <div className="tmap [background:var(--band)] rounded-card p-[24px]">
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
    <div className={big ? "explore-g grid grid-cols-[7fr_4fr] gap-[48px] [align-items:start] big" : "explore-g grid grid-cols-[7fr_4fr] gap-[48px] [align-items:start]"}>
      {big ? finder : null}
      <div>
        <StatesMap rows={rows} />
        <div className="legend flex flex-wrap [gap:8px_24px] mt-[12px] text-[16px] text-(--ink-2) items-center">
          <span>
            <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px] live" />
            Full ballot guide
          </span>
          <span>
            <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px]" />
            Members of Congress, FEC filings and local offices
          </span>
        </div>
      </div>
      {big ? null : finder}
    </div>
  );
}
