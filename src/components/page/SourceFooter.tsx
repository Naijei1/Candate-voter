import type { ReactNode } from "react";

export const srcdClasses = "srcd max-w-[none]";

type Props = { open?: boolean; id?: string; children: ReactNode; summary?: string; className?: string };

export function SourceFooter({ children, summary, className, id, open }: Props) { if (!summary) return <div id={id} className={className ?? "src muted mt-4"}>{children}</div>; return (<details open={open} className={className ?? srcdClasses}><summary>{summary}</summary>{children}</details>); }
