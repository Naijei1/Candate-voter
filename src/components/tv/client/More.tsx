"use client";
import { Button } from "@/components/ui";

import { useState } from "react";

export function More({ short, rest, context, className = "mo" }: { short: string; rest: string; context: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={className}>
      <span>{short}</span>
      <span className="mo-rest" hidden={!open}>{rest}</span>{" "}
      <Button className="more [font:600_16px_var(--sans)] text-(--link) [background:none] [border:0] [padding:10px_4px] [margin:-10px_0] cursor-pointer underline [text-underline-offset:3px] [button&]:min-h-[44px]" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="mo-l">{open ? "Less" : "More"}</span>
        <span className="sr"> of {context}</span>
      </Button>
    </span>
  );
}
