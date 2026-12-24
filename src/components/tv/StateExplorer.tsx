
import { Input } from "@/components/ui";
import { statePath, hasFullGuide, enabledStates, type StateCode, withBasePath } from "@/lib/model";
import { StatesMap, type StateRow } from "@/components/tv/client/StatesMap";
import { StateSelect } from "@/components/tv/client/StateSelect";
import { stateRegions } from "@/lib/geo";
export function stateRows(): StateRow[] {
  return enabledStates().map(state => ({ code: state.code, name: state.name, href: statePath(state), covered: hasFullGuide(state), houseDistricts: state.houseDistricts })); }
export function StateExplorer({ id, note }: { id: string; big?: boolean; note?: React.ReactNode; }) { return <><StatesMap id={id} rows={stateRows()} map={stateRegions()} />{note}</>; }
export type StateSection = "races" | "delegation" | "incoming" | "local" | "news";
export function StatePick({ to, current, id = `state-pick-${to}`, label = "Another state", submitLabel = "Open state" }: { to: StateSection; current?: StateCode; id?: string; label?: string; submitLabel?: string; }) {
  const states = enabledStates().slice().sort((a, b) => a.name.localeCompare(b.name, "en")).map((state) => ({ value: state.code, label: state.name }));
  const options = current ? states : [{ value: "", label: "Choose a state" }, ...states];
  return (<form className="flex flex-wrap items-end gap-3 my-4" action={withBasePath("/states/go")} method="get"> <Input label="Destination" type="hidden" name="to" value={to} />
    <StateSelect label={label} id={id} initial={current ?? ""} options={options} submitLabel={submitLabel} /></form>); }
