import { TextLink } from "@/components/ui/TextLink"; import { sectionClasses } from "@/components/page/Section"; import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter"; import { Button } from "@/components/ui"; import { FUNDING_PARTS, type FundingBreakdown, type FundingPart } from "@/lib/finance/ingest";
import { money as formatMoney, shortMoney } from "@/lib/core/index"; import { lastName } from "@/lib/tv/nav";
import { type PersonView, type RaceView, campaignCommittee, latestGifts, pacPath, periodLong, reportsFor, type GiftRow, outsideFor, outsideSpending } from "@/lib/tv/view";
import { ReportButton } from "@/components/tv/client/Report"; import { SectionHead, PartyTag } from "@/components/ui/Guide"; import { ExtLink } from "@/components/tv/ExtLink";
import { dayLabel } from "@/lib/format";
export function dollars(value: number): string { return formatMoney(Math.round(value)).replace(/\.00$/, ""); }
function GiftName({ row }: { row: GiftRow }) { const path = pacPath(row.committeeId); const text = <span title={row.short === row.name ? undefined : row.name}>{row.short}</span>;
  return path ? <TextLink href={path}>{text}</TextLink> : text; }
export function MoneyView({ person }: { person: PersonView & { funding: FundingBreakdown } }) { const funding = person.funding; const committee = campaignCommittee(person); const reports = reportsFor(person);
  const gifts = latestGifts(person); const outside = outsideFor(person); const top = Math.max(1, ...reports.map((report) => report.receipts)); const ok = funding.status === "ok"; const surname = lastName(person.name);
  return (<PageShell nested crumbs={[{ href: "/", label: "Home" }, { href: "/finance", label: "Finances" }, { label: person.name }]} title={<>Who gives to {person.name}</>} >
      <section className={`sec${ok ? " grid gap-8 lg:grid-cols-2" : ""}`} aria-label="Where the money came from"> <FundingBlock name={person.name} row={funding} />
        {ok ? (<dl className="grid"><div><dt>Spent</dt><dd className="num tabular-nums">{shortMoney(funding.disbursements ?? 0)}</dd></div><div><dt>Cash left</dt><dd className="num tabular-nums">{shortMoney(funding.cash ?? 0)}</dd></div></dl>) : null}
      </section> {gifts ? (<section className={sectionClasses} aria-labelledby="h-pac"> <SectionHead id="h-pac" title="Groups that gave" />
          <p className="sec-sub">From the report for {periodLong(gifts.start, gifts.end)}.</p> <ul className="p-0 my-4"> {gifts.rows.map((row) => (<li key={`${row.committeeId}-${row.name}`}>
                <span><GiftName row={row} />{row.short === row.name ? null : (<details className="block muted mt-1"><summary>Full name<span className="sr"> of {row.short}</span></summary>{row.name}</details>)}</span>
                <b className="num tabular-nums">{dollars(row.total)}</b></li>))} </ul>
          <SourceFooter summary="Sources"><p className="fnote"><ExtLink href={gifts.sourceUrl} icon>{gifts.fileNumber ? `FEC filing ${gifts.fileNumber}` : "FEC filing"}</ExtLink></p></SourceFooter>
        </section>) : null} {reports.length > 0 ? (<details className="disc rounded-card" id="reports"> <summary><span className="sec-t sm">Raised in each report</span></summary> <div className="p-3">
            <div className="flex flex-col gap-2 my-4" role="group" aria-label="Raised in each report"> {reports.map((report) => { const label = periodLong(report.start, report.end);
                return (<div className="grid md:grid-cols-3 gap-3 items-center" key={`${report.start}-${report.end}`}> <div><span>{label}</span></div>
                    <div className="h-3 rounded-ui bg-ctl overflow-hidden" role="img" aria-label={`Raised ${dollars(report.receipts)} in the report for ${label}`}>
                      <span className="block h-full rounded-ui bg-accent" style={{ width: `${((report.receipts / top) * 100).toFixed(1)}%` }} /> </div>
                    <span className="font-bold tabular-nums text-right" title={dollars(report.receipts)}>{shortMoney(report.receipts)}</span></div>); })} </div> <SourceFooter summary="Sources">
              <ul className="my-4 grid">{[...reports].reverse().map((report) => (<li key={report.fileNumber}><ExtLink href={report.sourceUrl} icon>FEC filing {report.fileNumber}</ExtLink></li>))}</ul></SourceFooter></div>
        </details>) : null} {outside ? (<section className={sectionClasses} aria-labelledby="h-o"> <SectionHead id="h-o" title="Outside groups" />
          <p className="sec-sub">Groups that spent on their own, not money the campaign received.</p> <p>For {person.name}: <b className="num tabular-nums">{dollars(outside.support)}</b></p>
          <p>Against {person.name}: <b className="num tabular-nums">{dollars(outside.oppose)}</b></p>
          <SourceFooter summary="Sources"><p className="fnote"><ExtLink href={outside.sourceUrl} icon>FEC outside spending</ExtLink></p></SourceFooter> </section>) : null} <p className="page-f">
        <Button variant="primary" href={`/candidates/${person.id}`}>See {surname}’s profile</Button>
        {committee ? (<ExtLink href={`https://www.fec.gov/data/receipts/?committee_id=${committee.committeeId}`} icon>People who gave over $200, on the FEC website</ExtLink>) : null}
        <ReportButton candidateId={person.id} /></p></PageShell>); }
export function MoneyList({ race, level = 3 }: { race: RaceView; level?: 3 | 4 }) { const outside = outsideSpending(race); const Sub = level === 3 ? "h3" : "h4"; return (<>
      <ul className="p-0 my-4 grid md:grid-cols-2 gap-5"> {race.people.map((person) => { const row = person.funding; const ok = row?.status === "ok" && row.receipts != null;
          const top = ok && row ? largestFirst(row)[0] : null; return (<li className="card space-y-3" key={person.id}>
              <p className="flex flex-wrap gap-3 items-center"><TextLink href={`/candidates/${person.id}`}>{person.name}</TextLink> <PartyTag party={person.party} size="sm" /></p>
              {ok && row ? (<><p className="mt-3">Raised <b className="num tabular-nums">{shortMoney(row.receipts ?? 0)}</b>.</p>{top ? <p className="muted">{`${top.amount * 2 > (row.receipts ?? 0) ? "Most" : "The largest share"} came from ${lowerFirst(top.label)}.`}</p> : null}</>) : (<p className="muted">No totals reported to the Federal Election Commission.</p>)}
              {ok && (row?.receipts ?? 0) > 0 ? (<Button variant="secondary" size="sm" href={`/finance/candidates/${person.id}`}>Who gives to {lastName(person.name)}</Button>) : null}</li>); })} </ul>
      {outside.length > 0 ? (<> <Sub className="sub-h">Outside groups</Sub> <p className="sec-sub">Groups that spent on their own, not money the campaigns received.</p> <ul className="m-0 p-0 grid gap-3">
            {outside.map((row) => (<li key={row.person.id}><p>For {row.person.name}: <b className="num tabular-nums">{shortMoney(row.support)}</b></p><p>Against {row.person.name}: <b className="num tabular-nums">{shortMoney(row.oppose)}</b></p></li>))}
          </ul> <details className="srcd"> <summary>Sources</summary>
            <ul className="my-4 grid">{outside.map((row) => (<li key={row.person.id}><ExtLink href={row.sourceUrl} icon>FEC outside spending, {row.person.name}</ExtLink></li>))}</ul></details> </>) : null} </>); }
const PLAIN_SOURCE: Record<FundingPart, string> = { individuals: "Individual people", committees: "Political action committees (PACs) and other groups", self: "The candidate’s own money", other: "Loans, transfers and refunds", };
function wholeDollars(value: number): string { return formatMoney(Math.round(value)).replace(/\.00$/, ""); }
export function largestFirst(row: FundingBreakdown): Array<{ key: FundingPart; label: string; className: string; amount: number }> { return FUNDING_PARTS.map((part) => ({ key: part.key, label: PLAIN_SOURCE[part.key], className: part.className, amount: row[part.key] ?? 0 })).filter((part) => part.amount > 0).sort((a, b) => b.amount - a.amount); }
export function lowerFirst(text: string): string { return text.charAt(0).toLowerCase() + text.slice(1); }
function fundingLabel(name: string, row: FundingBreakdown): string { const parts = largestFirst(row).map((part) => `${lowerFirst(part.label)} ${shortMoney(part.amount)}`); return `${name} raised ${shortMoney(row.receipts ?? 0)}: ${parts.join(", ")}.`; }
export function FundingBar({ name, row }: { name: string; row: FundingBreakdown; compact?: boolean }) { const parts = largestFirst(row); if (parts.length === 0 || !row.receipts || row.receipts <= 0) return null;
  return (<div className="flex h-8 overflow-hidden gap-1" role="img" aria-label={fundingLabel(name, row)}>
      {parts.map((part) => (<span key={part.key} className={`flex items-center overflow-hidden ${part.className}`} style={{ flexGrow: Number(((part.amount / (row.receipts || 1)) * 1000).toFixed(1)) }} title={`${part.label} ${wholeDollars(part.amount)}`} />))}</div>); }
export function FundingKey({ row, compact }: { row: FundingBreakdown; compact?: boolean }) { const parts = largestFirst(row); if (parts.length === 0) return null;
  return (<ul className={compact ? "grid gap-2 mt-3" : "flex flex-wrap gap-5 mt-4"} aria-label="Where the money came from, largest first">
      {parts.map((part) => (<li key={part.key}><i className={`inline-block w-6 h-4 ${part.className}`} aria-hidden="true" /><span>{part.label}</span><b className="num tabular-nums">{shortMoney(part.amount)}</b></li>))}</ul>); }
export function fundingCoverage(row: FundingBreakdown): string { return `Federal Election Commission totals, ${row.cycle} cycle${row.coverageEnd ? `, through ${dayLabel(row.coverageEnd)}` : ""}`; }
export function FundingBlock({ name, row }: { name: string; row: FundingBreakdown | null }) {
  if (!row || row.status !== "ok" || row.receipts == null) { return (<div className="mt-2"><p className="missing-record">This campaign has reported no totals to the Federal Election Commission (FEC).</p>{row ? (<p className="fnote"><ExtLink href={row.sourceUrl} icon>FEC committee page</ExtLink></p>) : null}</div>); }
  return (<div className="mt-2"> <p className="my-4">Raised <b className="num tabular-nums">{shortMoney(row.receipts)}</b></p>
      {row.receipts > 0 ? (<><FundingKey row={row} /><FundingBar name={name} row={row} /></>) : null}
      <SourceFooter summary="Sources"><p className="fnote"><ExtLink href={row.sourceUrl} icon>{fundingCoverage(row)}</ExtLink></p></SourceFooter></div>); }
