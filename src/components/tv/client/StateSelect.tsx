"use client";
import { useState } from "react";
import { SelectMenu, type SelectMenuOption } from "@/components/select-menu";

export function StateSelect({ id, label, initial, options }: { id: string; label: string; initial: string; options: SelectMenuOption[] }) {
  const [value, setValue] = useState(initial);
  return <div className="pick-w w-full"><SelectMenu id={id} name="state" label={label} value={value} onChange={setValue} options={options} /></div>;
}
