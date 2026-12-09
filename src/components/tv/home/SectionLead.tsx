import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "../Icon";

/** Serif title, one line of lead and the link to the full page, all on the left gutter. Shared by every homepage section. */
export function SectionLead({
  id,
  title,
  children,
  more,
}: {
  id: string;
  title: string;
  children?: ReactNode;
  more?: { href: string; label: string };
}) {
  return (
    <div className="sl">
      <div className="sl-t">
        <h2 id={id} className="sl-h">
          {title}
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
