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
    <div className="tmap [background:var(--band)] rounded-[12px] p-[24px] [@media(max-width:760px)]:p-[12px] [&_+_.legend_.sw.live]:[background:var(--map-hover)] [&_+_.legend_.sw.live]:[border-color:#fff] [&_+_.legend_.sw:not(.live)]:[background:var(--map-1)] [&_+_.legend_.sw:not(.live)]:[border-color:rgb(206_211_217_/_60%)]">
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
    <div className={big ? "explore-g grid grid-cols-[7fr_4fr] gap-[48px] [align-items:start] [&.big]:grid-cols-[4fr_7fr] [&.big]:mt-[32px] [@media(max-width:1000px)]:grid-cols-[minmax(0,_1fr)] [@media(max-width:1000px)]:gap-[40px] [@media(max-width:1000px)]:[&.big]:grid-cols-[minmax(0,_1fr)] [@media(max-width:1000px)]:[&.big]:gap-[40px] big" : "explore-g grid grid-cols-[7fr_4fr] gap-[48px] [align-items:start] [&.big]:grid-cols-[4fr_7fr] [&.big]:mt-[32px] [@media(max-width:1000px)]:grid-cols-[minmax(0,_1fr)] [@media(max-width:1000px)]:gap-[40px] [@media(max-width:1000px)]:[&.big]:grid-cols-[minmax(0,_1fr)] [@media(max-width:1000px)]:[&.big]:gap-[40px]"}>
      {big ? finder : null}
      <div>
        <StatesMap rows={rows} />
        <div className="legend flex flex-wrap [gap:8px_24px] mt-[12px] text-[16px] text-(--ink-2) items-center [&_span]:inline-flex [&_span]:items-center [&_span]:gap-[8px] [&_.hint]:ml-auto [@media(max-width:760px)]:[&_.hint]:ml-0">
          <span>
            <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0] live" />
            Full ballot guide
          </span>
          <span>
            <i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] [&.in]:[background:var(--map-1)] [&.on]:[background:#fff] [&.on]:[border-color:#fff] [&.live]:[background:var(--map-on)] [&.live]:[border-color:var(--map-on)] rounded-[6px] [&.rep]:[background:var(--map-1)] [&.rep]:[border-color:var(--border-strong)] [&.dem]:[background:var(--map-hover)] [&.dem]:[border-color:var(--border-strong)] [&.none]:[background:var(--map-0)] [&.none]:[border-color:var(--border-strong)] [&.r]:[background:var(--ramp-2)] [&.r]:[border:0] [&.s]:[background:repeating-linear-gradient(135deg,_var(--ramp-2)_0_3px,_transparent_3px_6px)] [&.s]:[box-shadow:inset_0_0_0_1px_var(--ramp-2)] [&.s]:[border:0]" />
            Members of Congress, FEC filings and local offices
          </span>
        </div>
      </div>
      {big ? null : finder}
    </div>
  );
}
