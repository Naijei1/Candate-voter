"use client";

import type { ReactNode } from "react";
import { Button, Chip, Input, Select, type SelectProps } from "@/components/ui";

type Props = { children: ReactNode; className?: string };

export function FilterBar({ children, className = "flex flex-wrap items-end gap-3" }: Props) {
  return <div className={className}>{children}</div>;
}

export function FilterField({ children, className = "" }: Props) {
  return (
    <div className={`field flex flex-col gap-[6px] [&_label]:text-[16px] [&_label]:font-semibold ${className}`}>
      {children}
    </div>
  );
}

export function FilterSelect({ all, options, ...props }: SelectProps & { all?: string }) {
  return (
    <FilterField>
      <Select {...props} options={all ? [{ value: "", label: all }, ...options] : options} />
    </FilterField>
  );
}

FilterBar.Select = Select;
FilterBar.Input = Input;
FilterBar.Chip = Chip;
FilterBar.Button = Button;
