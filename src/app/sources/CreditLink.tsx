import type { ReactNode } from "react";

export function creditNeedsLink(license: string): boolean {
  return /^CC BY(?:-SA)?(?:\s|$)/.test(license);
}

export function CreditLink({ href, children, label }: { href: string; children: ReactNode; label?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      {label ? <span className="sr">{` (${label})`}</span> : null}
      <span className="sr"> (opens in new tab)</span>
    </a>
  );
}
