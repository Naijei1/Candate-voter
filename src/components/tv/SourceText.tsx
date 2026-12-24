import type { ReactNode } from "react";

export function SourceText({ href, children }: { href?: string | null; children: ReactNode }) {
  const host = href && URL.canParse(href) ? new URL(href).hostname.replace(/^www\./, "") : null;
  return <span>{children}{host ? <span className="muted"> ({host})</span> : null}</span>;
}
