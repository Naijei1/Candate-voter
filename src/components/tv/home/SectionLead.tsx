import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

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
    <div className="sl flex justify-between gap-[24px] mb-[40px] [&.c]:[flex-direction:row] [&.c]:items-end [&.c]:text-left [&.c_.sl-h]:max-w-[none] [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:items-start [@media(max-width:760px)]:mb-[28px] [@media(max-width:760px)]:[&.c]:items-start [&.c_.sl-p]:max-w-[60ch] items-end [flex-direction:row] text-left [&.c_.sl-p]:[margin-inline:0] [@media(max-width:760px)]:[&.c]:flex-col">
      <div className="sl-t">
        <h2 id={id} className="sl-h max-w-[none] [font:700_clamp(28px,_4.2vw,_48px)/1.08_var(--serif)] tracking-[-.015em] text-(--text) max-w-[24ch]">
          {title}
        </h2>
        {children ? <p className="sl-p text-(--text-muted) text-[18px] mt-[12px] max-w-[62ch]">{children}</p> : null}
      </div>
      {more ? (
        <Link className="sl-more [&:hover]:[text-decoration-thickness:2px] inline-flex items-center gap-[6px] min-h-[44px] text-(--link) font-semibold underline [text-underline-offset:4px] flex-none" href={more.href}>
          {more.label}
          <Icon name="arrow" size="sm" />
        </Link>
      ) : null}
    </div>
  );
}
