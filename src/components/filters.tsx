import type { ReactNode } from "react";
import type { SelectProps } from "@/components/ui";
import { Button, Chip, Empty, Input, Select } from "@/components/ui";

type EmptyStateProps = { title: string; hint?: ReactNode; action?: ReactNode; children?: ReactNode };

export function EmptyState({ title, hint, action, children }: EmptyStateProps) { return <Empty title={title} action={action}>{hint}{children}</Empty>; }

type FilterBarProps = { children: ReactNode; className?: string };

function Filters({ children, className = "flex flex-wrap items-end gap-3" }: FilterBarProps) { return <div className={className}>{children}</div>; }

export const FilterBar = Object.assign(Filters, { Select, Input, Chip, Button });
export function FilterField({ children, className = "" }: FilterBarProps) { return (<div className={`field ${className}`}>{children}</div>); }

export function FilterSelect({ all, options, ...props }: SelectProps & { all?: string }) { return (<FilterField><Select {...props} options={all ? [{ value: "", label: all }, ...options] : options} /></FilterField>); }
