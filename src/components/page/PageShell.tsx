import type { ReactNode } from "react";
import { Crumbs, type Crumb } from "@/components/ui/Guide";
import { SourceFooter } from "./SourceFooter";

export const wrapperClasses = "wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0";
const root = "page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]";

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
  const heading = <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">{title}</h1>;
  const header = (
    <>
      {kicker}
      {actions ? <div className="flex flex-wrap items-baseline [gap:8px_20px]">{heading}{actions}</div> : heading}
      {lede && <div className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">{lede}</div>}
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
