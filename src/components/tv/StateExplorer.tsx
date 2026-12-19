import { stateOptions } from "@/lib/data/states";
import { US_POSTALS } from "@/lib/geo/us-states";
import { fullGuideStates, isStateCode, enabledStates, type StateCode } from "@/lib/states";
import { StateFinder, type StateRow } from "@/components/tv/client/Maps";
import { UsGeoMapControls } from "@/components/tv/client/UsGeoMapControls";
import { UsGeoMap } from "@/components/tv/UsGeoMap";
import { Button, Input, Select } from "@/components/ui";
import { withBasePath } from "@/lib/base-path";

export function stateRows(): StateRow[] {
  const covered = new Set<string>(fullGuideStates().map((state) => state.code));
  const rows = stateOptions().filter((option) => US_POSTALS.has(option.postal) && isStateCode(option.postal)).map((option) => ({ code: option.postal, name: option.name, href: `/states/${option.postal.toLowerCase()}`, covered: covered.has(option.postal), }));
  return [...rows.filter((row) => row.covered), ...rows.filter((row) => !row.covered)];
}

function StatesMap({ rows }: { rows: StateRow[] }) { return (<div className="tmap [@media(max-width:760px)]:[padding:12px] [background:var(--band)] rounded-card p-[24px]"><UsGeoMapControls><UsGeoMap states={rows} idBase="states-map" label="United States map. Each state opens its page." /></UsGeoMapControls></div>); }

export function StateExplorer({ id, big, note }: { id: string; big?: boolean; note?: React.ReactNode }) {
  const rows = stateRows();
  const finder = (<div><StateFinder id={id} rows={rows} />{note}</div>);
  return (<div className={big ? "explore-g grid grid-cols-[7fr_4fr] gap-[48px] [align-items:start] big" : "explore-g grid grid-cols-[7fr_4fr] gap-[48px] [align-items:start]"}>
      {big ? finder : null}
      <div>
        <StatesMap rows={rows} />
        <div className="legend flex flex-wrap [gap:8px_24px] mt-3 text-[16px] text-(--ink-2) items-center">
          <span><i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px] live" />Full ballot guide</span>
          <span><i className="sw inline-block w-[16px] h-[16px] [background:var(--map-0)] [border:1px_solid_var(--map-2)] rounded-[6px]" />Members of Congress, FEC filings and local offices</span></div>
      </div>
      {big ? null : finder}</div>);
}

export type StateSection = "races" | "delegation" | "incoming" | "local" | "news";

export function StatePick({ to, current, id = `state-pick-${to}`, label = "Another state" }: { to: StateSection; current?: StateCode; id?: string; label?: string; }) {
  const options = enabledStates().slice().sort((a, b) => a.name.localeCompare(b.name, "en")).map((state) => ({ value: state.code, label: state.name }));
  return (<form className="cj flex flex-wrap items-end gap-3 [margin:8px_0_24px]" action={withBasePath("/states/go")} method="get">
      <Input label="Destination" type="hidden" name="to" value={to} />
      <div className="field"><Select label={label} id={id} name="state" defaultValue={current ?? options[0]?.value} options={options} /></div>
      <Button variant="primary" type="submit">Open state</Button></form>);
}
