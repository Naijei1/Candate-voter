import type { ReactNode } from "react";
import { Crumbs, type Crumb } from "@/components/ui/Guide";
import { SourceFooter } from "./SourceFooter";

export const wrapperClasses = "wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]";
const root = "page-root";

type Props = {
  headerClassName?: string;
  nested?: boolean;
  title: ReactNode;
  lede?: ReactNode;
  kicker?: ReactNode;
  crumbs?: Crumb[];
  sources?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  as?: "div" | "article";
};

export function PageShell({ headerClassName, nested, title, lede, kicker, crumbs, sources, actions, children, className = "", as: Wrapper = "div" }: Props) {
  const heading = <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">{title}</h1>;
  const header = (
    <>
      {kicker}
      {actions ? <div className="flex flex-wrap items-baseline [gap:8px_20px]">{heading}{actions}</div> : heading}
      {lede && <div className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch]">{lede}</div>}
    </>
  );
  return (
    <Wrapper className={`${wrapperClasses} ${nested ? "" : root} ${className}`}>
      {crumbs && <Crumbs items={crumbs} />}
      {headerClassName ? <div className={headerClassName}>{header}</div> : header}
      {children}
      {sources && <SourceFooter>{sources}</SourceFooter>}
    </Wrapper>
  );
}
