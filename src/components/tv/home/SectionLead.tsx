import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "../Icon";

/** Optional eyebrow, serif title, one line of lead and the link to the full page. Shared by every homepage section. */
export function SectionLead({
  id,
  eyebrow,
  title,
  accent,
  children,
  more,
  center = false,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  /** Words after the title set in the accent colour. */
  accent?: string;
  children?: ReactNode;
  more?: { href: string; label: string };
  center?: boolean;
}) {
  return (
    <div className={`sl${center ? " c" : ""}`}>
      <div className="sl-t">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2 id={id} className="sl-h">
          {title}
          {accent ? <span className="acc"> {accent}</span> : null}
        </h2>
        {children ? <p className="sl-p">{children}</p> : null}
      </div>
      {more ? (
        <Link className="sl-more" href={more.href}>
          {more.label}
          <Icon name="arrow" size="sm" />
        </Link>
      ) : null}
    </div>
  );
}
