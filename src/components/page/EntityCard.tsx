import type { ReactNode } from "react";
import { NavigationLink as Link } from "@/components/ui/TextLink";

type Props = { href?: string; title: ReactNode; kicker?: ReactNode; meta?: ReactNode; badge?: ReactNode; children?: ReactNode; as?: "article" | "li"; };

export function EntityCard({ href, title, kicker, meta, badge, children, as: Card = "article" }: Props) {
  return (<Card className="entity">
      {kicker}
      <div className="entity-title">{href ? <Link href={href}><b>{title}</b></Link> : <b>{title}</b>}{badge}</div>
      {meta && <span className="sm">{meta}</span>}
      {children}</Card>);
}
