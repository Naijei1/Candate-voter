import type { ReactNode } from "react";

export const sectionClasses = "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]";

export const sectionTitleClasses = "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]";

type Props = {
  title: ReactNode;
  grouped?: boolean;
  subId?: string;
  sub?: ReactNode;
  id?: string;
  headingId?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  titleClassName?: string;
};

export function Section({ title, grouped, subId, sub, id, headingId, action, children, className, titleClassName }: Props) {
  const heading = <h2 id={headingId} className={titleClassName ?? sectionTitleClasses}>{title}</h2>;
  const lead = (
    <>
      {heading}
      {sub && <p id={subId} className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">{sub}</p>}
    </>
  );
  return (
    <section id={id} aria-labelledby={headingId} className={className ?? sectionClasses}>
      {grouped || action ? (
        <div className="sec-head flex [align-items:flex-end] justify-between gap-[16px] mb-[24px]">
          <div>{lead}</div>
          {action}
        </div>
      ) : lead}
      {children}
    </section>
  );
}
