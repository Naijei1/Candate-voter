import { Button, Input, Select } from "@/components/ui";
import { withBasePath } from "@/lib/base-path";
import { enabledStates, type StateCode } from "@/lib/states";

export type StateSection = "races" | "delegation" | "incoming" | "local" | "news";

export function StatePick({ to, current, id = `state-pick-${to}`, label = "Another state" }: { to: StateSection; current?: StateCode; id?: string; label?: string; }) {
  const options = enabledStates()
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((state) => ({ value: state.code, label: state.name }));
  return (
    <form className="cj st-pick" action={withBasePath("/states/go")} method="get">
      <Input label="Destination" type="hidden" name="to" value={to} />
      <div className="field">
        <Select
          label={label}
          id={id}
          name="state"
          defaultValue={current ?? options[0]?.value}
          options={options}
        />
      </div>
      <Button variant="primary" type="submit">Open state</Button>
    </form>
  );
}
