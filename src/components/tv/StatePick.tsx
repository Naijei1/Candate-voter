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
    <form className="cj flex flex-wrap items-end gap-[12px] [&_.field]:[min-width:min(280px,_100%)] [&_.field]:[flex:0_1_320px] [&_.field_label]:text-[16px] [&_.field_label]:text-(--text-muted) [@media(max-width:760px)]:[&_.ui-btn]:w-full [margin:8px_0_24px]" action={withBasePath("/states/go")} method="get">
      <Input label="Destination" type="hidden" name="to" value={to} />
      <div className="field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold">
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
