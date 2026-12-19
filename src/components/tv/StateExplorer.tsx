import { statePath, hasFullGuide, enabledStates, type StateCode } from "@/lib/model";
import { StatesMap, type StateRow } from "@/components/tv/client/Maps"; import { stateRegions } from "@/lib/geo";
import { Button, Input, Select } from "@/components/ui"; import { withBasePath } from "@/lib/model";
export function stateRows(): StateRow[] {
  return enabledStates().map(state => ({ code: state.code, name: state.name, href: statePath(state), covered: hasFullGuide(state), houseDistricts: state.houseDistricts })); }
export function StateExplorer({ id, note }: { id: string; big?: boolean; note?: React.ReactNode; }) { return <><StatesMap id={id} rows={stateRows()} map={stateRegions()} />{note}</>; }
export type StateSection = "races" | "delegation" | "incoming" | "local" | "news";
export function StatePick({ to, current, id = `state-pick-${to}`, label = "Another state" }: { to: StateSection; current?: StateCode; id?: string; label?: string; }) {
  const options = enabledStates().slice().sort((a, b) => a.name.localeCompare(b.name, "en")).map((state) => ({ value: state.code, label: state.name }));
  return (<form className="flex flex-wrap items-end gap-3 my-4" action={withBasePath("/states/go")} method="get"> <Input label="Destination" type="hidden" name="to" value={to} />
    <div className="field"><Select label={label} id={id} name="state" defaultValue={current ?? options[0]?.value} options={options} /></div> <Button variant="primary" type="submit">Open state</Button></form>); }
