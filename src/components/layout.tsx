import { AccountMenu } from "@/components/auth"; import { Toast, YoursLink } from "@/components/tv/client/Follow";
import { MobileNavigation, NavigationDrawer, PrimaryNav, SearchButton } from "./browser"; import { ReportButton, ReportDialog } from "@/components/tv/client/Report";
import { ExtLink } from "@/components/tv/ExtLink";
import { Button, Chip, Crumb, Crumbs, DropdownMenu, Empty, Icon, Input, NavigationLink as Link, Select, SelectProps, TextLink } from "@/components/ui";
import { dayLabel, stateConfig, statePath } from "@/lib/model"; import { HOME_NAV, MORE, MY_RACES, PRIMARY, SECTIONS, WHERE_TO_VOTE, menuLabel } from "@/lib/model";
import { Key, ReactNode } from "react"; export { MobileNavigation }; export { GoatCounter, ServiceWorker } from "./browser";
export function WhereToVote({ className = "ui-btn ui-btn--secondary ui-btn--md" }: { className?: string }) { const info = stateConfig().voterInfo; return (<ExtLink className={className} href={info.href} label={info.label} icon><Icon name="pin" size="sm" />{WHERE_TO_VOTE}</ExtLink>); }
const DATA_CHECKED = "2026-11-22";

function Brand() { return (<Link className="brand" href="/" aria-label="THE VOTE, home">
      <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="m12 4.2 2.3 4.8 5.2.7-3.8 3.7.9 5.2L12 16.1l-4.6 2.5.9-5.2-3.8-3.7 5.2-.7z" /></svg></span>
      <span className="flex flex-col items-center leading-none">
        <span className="brand-stars" aria-hidden="true">★ ★ ★</span><span className="brand-name" translate="no">THE VOTE</span></span></Link>); }

function AlertsButton() {
  return (<DropdownMenu label="Alerts" align="end" width={320} triggerVariant="icon" triggerClassName="bell" trigger={<Icon name="bell"/>} panel={<><h2>Alerts</h2>
      <p className="muted">Follow a race or candidate. We email you when a new Federal Election Commission report, a new candidate filing or certified results are posted.</p>
      <p className="muted">Alerts on bills and new laws are coming next.</p><p className="mt-3"><Button variant="primary" size="sm" href="/account">My watchlist</Button></p></>}/>); }

export function SiteHeader() {
  const state = stateConfig();
  return (<><header className="mast"><div className="wrap bar"><Brand /><PrimaryNav /><div className="actions"><SearchButton /><AlertsButton /><AccountMenu /><NavigationDrawer>
        <nav className="drawer" aria-label="All sections">
          {[HOME_NAV, ...PRIMARY].map((item) => (<Link key={item.href} className="flex gap-2 items-center" href={item.href}><Icon name={item.icon} size="sm" />{item.label}</Link>))}
          <h3>Your races</h3><YoursLink>{MY_RACES.label}</YoursLink><WhereToVote className="inline-flex items-center gap-1.5 font-semibold" /><AccountMenu drawer /><h3>More</h3>
          {MORE.map((item) => <Link key={item.id} href={item.href}>{menuLabel(item)}</Link>)}
          <TextLink href={statePath(state)}>All {state.name} races</TextLink><TextLink href="/officeholders">Who holds office now</TextLink>

          <TextLink href="/sources">Where our facts come from</TextLink></nav></NavigationDrawer></div></div></header>

  </>); }

export function SiteFooter() {
  const state = stateConfig();
  return (<><footer className="foot"><div className="wrap"><div className="intro"><Brand /><p>U.S. Senate and House races in all 50 states. Full ballot guide for {state.name}.</p></div>
          <nav className="directory" aria-label="Footer sections">{SECTIONS.map((item) => (<Link key={item.id} href={item.href}>{menuLabel(item)}</Link>))}</nav><ul className="directory">
            <li><WhereToVote /></li>{["Sources", "Report an error", "Accessibility", "Privacy", "Terms", "Contact"].map(label => (
              <li key={label}>{label === "Report an error" ? <ReportButton>{label}</ReportButton> : <TextLink href={`/${label.toLowerCase()}`}>{label}</TextLink>}</li>))}</ul>
          <p className="credit">THE VOTE, {state.cycle} elections. Data last checked {dayLabel(DATA_CHECKED)}.</p></div></footer><ReportDialog /><Toast /></>); }

export const sectionClasses = "sec";

export const sectionTitleClasses = "sec-t";

type SectionProps = { title: ReactNode; grouped?: boolean; subId?: string; sub?: ReactNode; id?: string; headingId?: string; action?: ReactNode; children: ReactNode; className?: string; titleClassName?: string; };

export function Section({ title, grouped, subId, sub, id, headingId, action, children, className, titleClassName }: SectionProps) {
  const heading = <h2 id={headingId} className={titleClassName ?? sectionTitleClasses}>{title}</h2>;
  const lead = (<>{heading}{sub && <p id={subId} className="sec-sub">{sub}</p>}</>);
  return (<section id={id} aria-labelledby={headingId} className={className ?? sectionClasses}>{grouped || action ? (<div className="sec-head"><div>{lead}</div>{action}</div>) : lead}{children}</section>); }

type EmptyStateProps = { title: string; hint?: ReactNode; action?: ReactNode; children?: ReactNode };

export function EmptyState({ title, hint, action, children }: EmptyStateProps) { return <Empty title={title} action={action}>{hint}{children}</Empty>; }

type Stat = { label: string; value: ReactNode; hint?: ReactNode };

const layouts = { 1: "grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" };

export function StatGrid({ stats, columns = 4 }: { stats: Stat[]; columns?: keyof typeof layouts }) { return (<dl className={`mstats grid gap-4 my-4 ${layouts[columns]}`}>
      {stats.map(({ label, value, hint }) => (<div className="card" key={label}><dt>{label}</dt><dd className="num tabular-nums">{value}</dd>{hint != null && <dd className="muted">{hint}</dd>}</div>))}</dl>); }

type FilterBarProps = { children: ReactNode; className?: string };

function Filters({ children, className = "flex flex-wrap items-end gap-3" }: FilterBarProps) { return <div className={className}>{children}</div>; }

export const FilterBar = Object.assign(Filters, { Select, Input, Chip, Button });
export function FilterField({ children, className = "" }: FilterBarProps) { return (<div className={`field ${className}`}>{children}</div>); }

export function FilterSelect({ all, options, ...props }: SelectProps & { all?: string }) { return (<FilterField><Select {...props} options={all ? [{ value: "", label: all }, ...options] : options} /></FilterField>); }



type EntityCardProps = { href?: string; title: ReactNode; kicker?: ReactNode; meta?: ReactNode; badge?: ReactNode; children?: ReactNode; as?: "article" | "li"; };

export function EntityCard({ href, title, kicker, meta, badge, children, as: Card = "article" }: EntityCardProps) { return (<Card className="entity">{kicker}
      <div className="entity-title">{href ? <Link href={href}><b>{title}</b></Link> : <b>{title}</b>}{badge}</div>{meta && <span className="sm">{meta}</span>}
      {children}</Card>); }

export const wrapperClasses = "wrap";


type PageShellProps = { headerClassName?: string; nested?: boolean; title: ReactNode; lede?: ReactNode; kicker?: ReactNode; crumbs?: Crumb[]; sources?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; as?: "div" | "article"; };

export function PageHeader({ title, kicker, lede, actions }: PageShellProps) {
  const heading = <h1>{title}</h1>;
  return (<>{kicker}{actions ? <div className="flex flex-wrap items-baseline gap-3">{heading}{actions}</div> : heading}{lede && <div className="lede">{lede}</div>}</>); }

export function PageShell({ headerClassName, nested, title, lede, kicker, crumbs, sources, actions, children, className = "", as: Wrapper = "div" }: PageShellProps) {
  const header = <PageHeader title={title} kicker={kicker} lede={lede} actions={actions} />;
  return (<Wrapper className={`${wrapperClasses} ${nested ? "pt-10" : "page-root"} ${className}`}>{crumbs && <Crumbs items={crumbs} />}{headerClassName ? <div className={headerClassName}>{header}</div> : header}{children}{sources && <SourceFooter>{sources}</SourceFooter>}</Wrapper>); }

export const srcdClasses = "srcd";

type SourceFooterProps = { open?: boolean; id?: string; children: ReactNode; summary?: string; className?: string };

export function SourceFooter({ children, summary, className, id, open }: SourceFooterProps) { if (!summary) return <div id={id} className={className ?? "src muted mt-4"}>{children}</div>; return (<details open={open} className={className ?? srcdClasses}><summary>{summary}</summary>{children}</details>); }

type Column<T> = { label: string; render: (row: T) => ReactNode; hideLabel?: boolean; rowHeader?: boolean; className?: string; headerClassName?: string; };

type DataTableProps<T> = { rows: readonly T[]; cols: Column<T>[]; keyOf: (row: T) => Key; empty?: ReactNode; caption?: string; searchText?: (row: T) => string; rowId?: (row: T) => string; className?: string; };

export function DataTable<T>({ rows, cols, keyOf, empty, caption, searchText, rowId, className }: DataTableProps<T>) {
  if (!rows.length && empty != null) return empty;
  return (<table className={`tabular-nums ${className ?? "rtab mt-4"}`}>{caption && <caption className="sr">{caption}</caption>}
      <thead><tr>{cols.map((col, index) => <th key={`${col.label}-${index}`} scope="col" className={col.headerClassName}>{col.label}</th>)}</tr></thead><tbody>
        {rows.map(row => (<tr key={keyOf(row)} id={rowId?.(row)} data-s={searchText?.(row)}>
            {cols.map((col, index) => col.rowHeader ? (<th key={`${col.label}-${index}`} scope="row" className={col.className}>{col.render(row)}</th>) : (<td key={`${col.label}-${index}`} data-label={col.hideLabel ? undefined : col.label} className={col.className}>{col.render(row)}</td>))}</tr>))}</tbody></table>); }
export function Chrome({ children }: { children: ReactNode }) {
  return <><SiteHeader /><main id="main" tabIndex={-1}>{children}</main><SiteFooter /><MobileNavigation /></>; }
