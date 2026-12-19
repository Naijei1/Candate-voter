import type { ReactNode } from "react";
import { TextLink, Icon, NavigationLink } from "@/components/ui";

export function Disclosure({ id, className, card, label, children }: {
  id?: string; className?: string; card?: boolean; label: ReactNode; children: ReactNode;
}) {
  return <details className={card ? "disc rounded-card" : className} id={id}>
    <summary>{card ? <span className="sec-t sm">{label}</span> : label}</summary>
    {children}
  </details>;
}

export function SectionLead({ id, title, children, more, }: { id: string; title: string; children?: ReactNode; more?: { href: string; label: string }; }) {
  return <div className="flex flex-wrap justify-between items-center gap-4 mb-6"><div><h2 id={id}>{title}</h2>{children && <p className="muted mt-2">{children}</p>}</div>
    {more && <TextLink href={more.href}>{more.label}</TextLink>}</div>; }

export function ViewAll({ href, children }: { href: string; children: ReactNode }) {
  return <NavigationLink className="viewall" href={href}>{children}<Icon name="right" size="sm" /></NavigationLink>;
}
export function SectionHead({ id, title, sub, action }: { id: string; title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return <div className="sec-head"><div><h2 id={id} className="sec-t">{title}</h2>
    {sub && <p className="sec-sub">{sub}</p>}</div>{action}</div>;
}
