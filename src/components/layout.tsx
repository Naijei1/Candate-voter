import { AccountMenu } from "@/components/auth"; import { Toast } from "@/components/tv/client/Follow"; import { AskDock } from "@/components/tv/client/AskDock"; import { nationalQuestions } from "@/lib/national";
import { AlertsButton, DrawerNav, MobileNavigation, NavigationDrawer, PrimaryNav, ScrollFlag } from "./browser"; import { HeaderSearch } from "./search/HeaderSearch"; import { ReportButton, ReportDialog } from "@/components/tv/client/Report";
import { Button, Crumb, Crumbs, NavigationLink as Link, TextLink } from "@/components/ui";
import { CYCLE, dayLabel, SECTIONS, menuLabel } from "@/lib/model"; import { dataFreshness } from "@/lib/freshness"; import { quickJumps } from "@/lib/search/jumps";
import { Key, ReactNode } from "react"; export { MobileNavigation }; export { GoatCounter, ServiceWorker } from "./browser";

function Brand() { return (<Link data-block className="brand" href="/" aria-label="THE VOTE, home">
      <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="m12 4.2 2.3 4.8 5.2.7-3.8 3.7.9 5.2L12 16.1l-4.6 2.5.9-5.2-3.8-3.7 5.2-.7z" /></svg></span>
      <span className="flex flex-col items-center leading-none">
        <span className="brand-stars" aria-hidden="true">★ ★ ★</span><span className="brand-name" translate="no">THE VOTE</span></span></Link>); }

export function SiteHeader() {
  return (<><header className="mast"><ScrollFlag /><div className="wrap bar"><Brand /><PrimaryNav /><div className="actions"><HeaderSearch jumps={quickJumps()} /><AlertsButton /><AccountMenu /><NavigationDrawer>
        <DrawerNav /></NavigationDrawer></div></div></header>

  </>); }

export function SiteFooter() {
  const dates = dataFreshness();
  return (<><footer className="foot"><div className="wrap"><div className="intro"><Brand /><p>Members of Congress, FEC filings and local offices in all 50 states.</p><Button href="/ballot" variant="secondary">Find my races</Button></div>
          <nav className="foot-col" aria-label="Footer sections" aria-labelledby="ft-sec"><h2 id="ft-sec" className="foot-h">Sections</h2><div className="directory">{SECTIONS.map((item) => (<Link data-block className="tap" key={item.id} href={item.href}>{item.label}{menuLabel(item) !== item.label && <span className="soon">· Coming next</span>}</Link>))}</div></nav><div className="foot-col"><h2 id="ft-help" className="foot-h">Trust &amp; help</h2><ul className="directory" aria-labelledby="ft-help">
            {["Sources", "Report an error", "Accessibility", "Privacy", "Terms", "Contact"].map(label => (
              <li key={label}>{label === "Report an error" ? <ReportButton className="tap">{label}</ReportButton> : <TextLink className="tap" href={`/${label.toLowerCase()}`}>{label}</TextLink>}</li>))}</ul></div>
          <p className="credit"><span>THE VOTE, {CYCLE} elections.</span> <span>Congress checked <time dateTime={dates.congress}>{dayLabel(dates.congress)}</time>.</span> <span>Governors checked <time dateTime={dates.governors}>{dayLabel(dates.governors)}</time>.</span> <span>Campaign money through <time dateTime={dates.money}>{dayLabel(dates.money)}</time>.</span></p></div></footer><ReportDialog /><Toast /></>); }

export const sectionClasses = "sec";


type SectionProps = { title: ReactNode; grouped?: boolean; subId?: string; sub?: ReactNode; id?: string; headingId?: string; action?: ReactNode; children: ReactNode; className?: string; titleClassName?: string; };

export function Section({ title, grouped, subId, sub, id, headingId, action, children, className, titleClassName }: SectionProps) {
  const heading = <h2 id={headingId} className={titleClassName ?? "sec-t"}>{title}</h2>;
  const lead = (<>{heading}{sub && <p id={subId} className="sec-sub">{sub}</p>}</>);
  return (<section id={id} aria-labelledby={headingId} className={className ?? sectionClasses}>{grouped || action ? (<div className="sec-head"><div>{lead}</div>{action}</div>) : lead}{children}</section>); }


type Stat = { label: string; value: ReactNode; hint?: ReactNode };

const layouts = { 1: "grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" };

export function StatGrid({ stats, columns = 4 }: { stats: Stat[]; columns?: keyof typeof layouts }) { return (<dl className={`mstats grid gap-4 my-4 ${layouts[columns]}`}>
      {stats.map(({ label, value, hint }) => (<div className="card" key={label}><dt>{label}</dt><dd className="num tabular-nums">{value}</dd>{hint != null && <dd className="muted">{hint}</dd>}</div>))}</dl>); }




type EntityCardProps = { href?: string; title: ReactNode; kicker?: ReactNode; meta?: ReactNode; badge?: ReactNode; children?: ReactNode; as?: "article" | "li"; };

export function EntityCard({ href, title, kicker, meta, badge, children, as: Card = "article" }: EntityCardProps) { return (<Card className="entity">{kicker}
      <div className="entity-title">{href ? <Link data-block href={href}><b>{title}</b></Link> : <b>{title}</b>}{badge}</div>{meta && <span className="sm">{meta}</span>}
      {children}</Card>); }

export const wrapperClasses = "wrap";


type PageShellProps = { headerClassName?: string; nested?: boolean; title: ReactNode; lede?: ReactNode; kicker?: ReactNode; crumbs?: Crumb[]; sources?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; as?: "div" | "article"; };

export function PageHeader({ title, kicker, lede, actions }: PageShellProps) {
  const heading = <h1>{title}</h1>;
  return (<>{kicker}{actions ? <div className="flex flex-wrap items-baseline gap-3">{heading}{actions}</div> : heading}{lede && <div className="lede">{lede}</div>}</>); }

export function PageShell({ headerClassName, nested, title, lede, kicker, crumbs, sources, actions, children, className = "", as: Wrapper = "div" }: PageShellProps) {
  const header = <PageHeader title={title} kicker={kicker} lede={lede} actions={actions} />;
  return (<Wrapper className={`${wrapperClasses} ${nested ? "pt-10" : "page-root"} ${className}`}>{crumbs && <Crumbs items={[{ href: "/", label: "Home" }, ...crumbs]} />}{headerClassName ? <div className={headerClassName}>{header}</div> : header}{children}{sources && <SourceFooter>{sources}</SourceFooter>}</Wrapper>); }


type SourceFooterProps = { source?: boolean; open?: boolean; id?: string; children: ReactNode; summary?: string; className?: string };

export function SourceFooter({ source, children, summary, className, id, open }: SourceFooterProps) { if (!summary) return <div id={id} className={className ?? "src muted mt-4"}>{source && "Source: "}{children}</div>; return (<details open={open} className={className ?? "srcd"}><summary>{summary}</summary>{children}</details>); }

type Column<T> = { label: string; render: (row: T) => ReactNode; hideLabel?: boolean; rowHeader?: boolean; className?: string; headerClassName?: string; };

type DataTableProps<T> = { rows: readonly T[]; cols: Column<T>[]; keyOf: (row: T) => Key; empty?: ReactNode; caption?: string; searchText?: (row: T) => string; rowId?: (row: T) => string; className?: string; };

export function DataTable<T>({ rows, cols, keyOf, empty, caption, searchText, rowId, className }: DataTableProps<T>) {
  if (!rows.length && empty != null) return empty;
  return (<table className={`tabular-nums ${className ?? "rtab mt-4"}`}>{caption && <caption className="sr">{caption}</caption>}
      <thead><tr>{cols.map((col, index) => <th key={`${col.label}-${index}`} scope="col" className={col.headerClassName}>{col.label}</th>)}</tr></thead><tbody>
        {rows.map(row => (<tr key={keyOf(row)} id={rowId?.(row)} data-s={searchText?.(row)}>
            {cols.map((col, index) => col.rowHeader ? (<th key={`${col.label}-${index}`} scope="row" className={col.className}>{col.render(row)}</th>) : (<td key={`${col.label}-${index}`} data-label={col.hideLabel ? undefined : col.label} className={col.className}>{col.render(row)}</td>))}</tr>))}</tbody></table>); }
export function Chrome({ children }: { children: ReactNode }) {
  return <><SiteHeader /><main id="main" tabIndex={-1}>{children}</main><SiteFooter /><MobileNavigation /><AskDock national={nationalQuestions()} /></>; }
