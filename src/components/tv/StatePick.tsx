import { withBasePath } from "@/lib/base-path";
import { enabledStates, type StateCode } from "@/lib/states";

export type StateSection = "races" | "delegation" | "incoming" | "local" | "news";

/** Plain GET form that opens one section of a state's page. Works without JavaScript. */
export function StatePick({ to, current, id = `state-pick-${to}`, label = "Another state" }: { to: StateSection; current?: StateCode; id?: string; label?: string }) {
  return (
    <form className="cj st-pick" action={withBasePath("/states/go")} method="get">
      <input type="hidden" name="to" value={to} />
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <select id={id} name="state" className="input" defaultValue={current}>
          {enabledStates()
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name, "en"))
            .map((state) => (
              <option key={state.code} value={state.code}>
                {state.name}
              </option>
            ))}
        </select>
      </div>
      <button className="btn red" type="submit">
        Open state
      </button>
    </form>
  );
}
