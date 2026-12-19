import type { ReactNode } from "react";
import { Crumbs, type Crumb } from "@/components/ui/Guide";
import { SourceFooter } from "./SourceFooter";

export const wrapperClasses = "wrap";
const root = "page-root";

type Props = { headerClassName?: string; nested?: boolean; title: ReactNode; lede?: ReactNode; kicker?: ReactNode; crumbs?: Crumb[]; sources?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; as?: "div" | "article"; };

export function PageHeader({ title, kicker, lede, actions }: Props) {
  const heading = <h1>{title}</h1>;
  return (<>{kicker}{actions ? <div className="flex flex-wrap items-baseline [gap:8px_20px]">{heading}{actions}</div> : heading}{lede && <div className="lede">{lede}</div>}</>);
}

export function PageShell({ headerClassName, nested, title, lede, kicker, crumbs, sources, actions, children, className = "", as: Wrapper = "div" }: Props) {
  const header = <PageHeader title={title} kicker={kicker} lede={lede} actions={actions} />;
  return (<Wrapper className={`${wrapperClasses} ${nested ? "" : root} ${className}`}>{crumbs && <Crumbs items={crumbs} />}{headerClassName ? <div className={headerClassName}>{header}</div> : header}{children}{sources && <SourceFooter>{sources}</SourceFooter>}</Wrapper>);
}
