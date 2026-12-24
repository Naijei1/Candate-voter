"use client";
import { useState } from "react";
import { Button } from "@/components/ui";
import { SelectMenu, type SelectMenuOption } from "@/components/select-menu";

export function StateSelect({ id, label, initial, options, submitLabel = "Open state" }: { id: string; label: string; initial: string; options: SelectMenuOption[]; submitLabel?: string }) {
  const [value, setValue] = useState(initial);
  return <>
    <div className="pick-w w-full"><SelectMenu id={id} name="state" label={label} value={value} onChange={setValue} options={options} /></div>
    <Button variant="primary" type="submit" disabled={!value}>{submitLabel}</Button>
  </>;
}
