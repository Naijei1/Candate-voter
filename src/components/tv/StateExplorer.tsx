import { statePath, hasFullGuide, enabledStates } from "@/lib/model";
import { StatesMap, type StateRow } from "@/components/tv/client/StatesMap";
import { stateRegions } from "@/lib/geo";
export function stateRows(): StateRow[] {
  return enabledStates().map(state => ({ code: state.code, name: state.name, href: statePath(state), covered: hasFullGuide(state), houseDistricts: state.houseDistricts })); }
export function StateExplorer({ id, note }: { id: string; big?: boolean; note?: React.ReactNode; }) { return <><StatesMap id={id} rows={stateRows()} map={stateRegions()} />{note}</>; }
