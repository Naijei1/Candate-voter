import type { ReactNode } from "react";
import Link from "next/link";

type Props = {
  href?: string;
  title: ReactNode;
  kicker?: ReactNode;
  meta?: ReactNode;
  badge?: ReactNode;
  children?: ReactNode;
  as?: "article" | "li";
};

export function EntityCard({ href, title, kicker, meta, badge, children, as: Card = "article" }: Props) {
  return (
    <Card className="fr-r [&_.sm]:text-[14px] [&_.sm]:text-(--text-subtle) [padding:16px_0] [border:0] rounded-none [background:none] [border-bottom:1px_solid_var(--border)]">
      {kicker}
      <div className="fr-h [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:text-(--text) flex flex-wrap items-baseline justify-between [gap:4px_16px]">
        {href ? <Link href={href}><b>{title}</b></Link> : <b>{title}</b>}
        {badge}
      </div>
      {meta && <span className="sm">{meta}</span>}
      {children}
    </Card>
  );
}
