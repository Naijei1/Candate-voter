import type { ReactNode } from "react";

export const sectionClasses = "sec";

export const sectionTitleClasses = "sec-t";

type Props = { title: ReactNode; grouped?: boolean; subId?: string; sub?: ReactNode; id?: string; headingId?: string; action?: ReactNode; children: ReactNode; className?: string; titleClassName?: string; };

export function Section({ title, grouped, subId, sub, id, headingId, action, children, className, titleClassName }: Props) {
  const heading = <h2 id={headingId} className={titleClassName ?? sectionTitleClasses}>{title}</h2>;
  const lead = (<>{heading}{sub && <p id={subId} className="sec-sub">{sub}</p>}</>);
  return (<section id={id} aria-labelledby={headingId} className={className ?? sectionClasses}>{grouped || action ? (<div className="sec-head"><div>{lead}</div>{action}</div>) : lead}{children}</section>);
}
