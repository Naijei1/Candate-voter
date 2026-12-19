import { stateOptions } from "@/lib/data/model"; import { US_POSTALS } from "@/lib/geo/index"; import { fullGuideStates, isStateCode, enabledStates, type StateCode } from "@/lib/states";
import { StateFinder, type StateRow } from "@/components/tv/client/Maps"; import { UsGeoMapControls } from "@/components/tv/client/UsGeoMapControls"; import { UsGeoMap } from "@/components/tv/UsGeoMap";
import { Button, Input, Select } from "@/components/ui"; import { withBasePath } from "@/lib/base-path";
export function stateRows(): StateRow[] { const covered = new Set<string>(fullGuideStates().map((state) => state.code));
  const rows = stateOptions().filter((option) => US_POSTALS.has(option.postal) && isStateCode(option.postal)).map((option) => ({ code: option.postal, name: option.name, href: `/states/${option.postal.toLowerCase()}`, covered: covered.has(option.postal), }));
  return [...rows.filter((row) => row.covered), ...rows.filter((row) => !row.covered)]; }
function StatesMap({ rows }: { rows: StateRow[] }) { return (<div className="rounded-card p-6"><UsGeoMapControls><UsGeoMap states={rows} idBase="states-map" label="United States map. Each state opens its page." /></UsGeoMapControls></div>); }
export function StateExplorer({ id, big, note }: { id: string; big?: boolean; note?: React.ReactNode }) { const rows = stateRows(); const finder = (<div><StateFinder id={id} rows={rows} />{note}</div>);
  return (<div className="grid gap-8 lg:grid-cols-2 items-start"> {big ? finder : null} <div> <StatesMap rows={rows} /> <div className="flex flex-wrap gap-3 mt-3 muted items-center">
          <span><i className="sw inline-block size-4 rounded-ui" />Full ballot guide</span>
          <span><i className="sw rep inline-block size-4 rounded-ui" />Members of Congress, FEC filings and local offices</span></div> </div> {big ? null : finder}</div>); }
export type StateSection = "races" | "delegation" | "incoming" | "local" | "news";
export function StatePick({ to, current, id = `state-pick-${to}`, label = "Another state" }: { to: StateSection; current?: StateCode; id?: string; label?: string; }) {
  const options = enabledStates().slice().sort((a, b) => a.name.localeCompare(b.name, "en")).map((state) => ({ value: state.code, label: state.name }));
  return (<form className="flex flex-wrap items-end gap-3 my-4" action={withBasePath("/states/go")} method="get"> <Input label="Destination" type="hidden" name="to" value={to} />
      <div className="field"><Select label={label} id={id} name="state" defaultValue={current ?? options[0]?.value} options={options} /></div> <Button variant="primary" type="submit">Open state</Button></form>); }
