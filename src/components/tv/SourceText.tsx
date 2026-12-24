import type { ReactNode } from "react";

export function sourceHost(href?: string | null): string | null {
  return href && URL.canParse(href) ? new URL(href).hostname.replace(/^www\./, "") : null;
}

export function SourceText({ href, children }: { href?: string | null; children: ReactNode }) {
  const host = sourceHost(href);
  return <span>{children}{host ? <span className="muted"> ({host})</span> : null}</span>;
}
