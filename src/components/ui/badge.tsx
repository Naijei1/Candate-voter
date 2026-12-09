import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const TONE = {
  slate: "border border-[var(--chip-border)] bg-[var(--chip-bg)] text-[var(--chip-text)]",
  dem: "border border-[var(--chip-border)] bg-[var(--chip-bg)] text-[var(--chip-text)]",
  rep: "border border-[var(--chip-border)] bg-[var(--chip-bg)] text-[var(--chip-text)]",
  other: "border border-[var(--chip-border)] bg-[var(--chip-bg)] text-[var(--chip-text)]",
} as const;

export function Badge({
  tone = "slate",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: keyof typeof TONE }) {
  return <span className={cn("inline-flex items-center rounded px-2 py-1 text-sm font-semibold", TONE[tone], className)} {...props} />;
}
