import type { ReactNode } from "react";
import { NavigationLink as Link } from "@/components/ui/TextLink";

type Props = { href?: string; title: ReactNode; kicker?: ReactNode; meta?: ReactNode; badge?: ReactNode; children?: ReactNode; as?: "article" | "li"; };

export function EntityCard({ href, title, kicker, meta, badge, children, as: Card = "article" }: Props) {
  return (<Card className="fr-r [&_.sm]:[font-size:14px] [&_.sm]:[color:var(--text-subtle)] [padding:16px_0] [border:0] rounded-none [background:none] [border-bottom:1px_solid_var(--border)]">
      {kicker}
      <div className="fr-h [&_a]:[min-height:44px] [&_a]:inline-flex [&_a]:items-center [&_a]:[color:var(--text)] flex flex-wrap items-baseline justify-between [gap:4px_16px]">{href ? <Link href={href}><b>{title}</b></Link> : <b>{title}</b>}{badge}</div>
      {meta && <span className="sm">{meta}</span>}
      {children}</Card>);
}
