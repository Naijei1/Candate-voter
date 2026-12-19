"use client";
import { Button } from "@/components/ui";
import { useState } from "react";
export function More({ short, rest, context, className = "mo" }: { short: string; rest: string; context: string; className?: string }) { const [open, setOpen] = useState(false); return (<span className={className}>
      <span>{short}</span> <span hidden={!open}>{rest}</span>{" "}
      <Button size="sm" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}><span>{open ? "Less" : "More"}</span><span className="sr"> of {context}</span></Button></span>); }
