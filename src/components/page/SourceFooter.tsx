import type { ReactNode } from "react";

export const srcdClasses = "srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none]";

type Props = { open?: boolean; id?: string; children: ReactNode; summary?: string; className?: string };

export function SourceFooter({ children, summary, className, id, open }: Props) {
  if (!summary) return <div id={id} className={className ?? "src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]"}>{children}</div>;
  return (
    <details open={open} className={className ?? srcdClasses}>
      <summary>{summary}</summary>
      {children}
    </details>
  );
}
