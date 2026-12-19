import type { ReactNode } from "react";

export const sectionClasses = "sec [margin-top:var(--sec-gap)]";

export const sectionTitleClasses = "sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]";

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
      {sub && <p id={subId} className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">{sub}</p>}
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
