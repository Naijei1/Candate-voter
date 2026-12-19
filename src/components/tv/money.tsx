import { Disclosure, SectionHead, SectionLead } from "@/components/blocks";
import { TextLink, Button, PartyTag } from "@/components/ui";
import { sectionClasses, PageShell, SourceFooter, StatGrid } from "@/components/layout";
import { type FundingBreakdown, largestFirst, lowerFirst, fundingLabel } from "@/lib/finance";
import { money as formatMoney, shortMoney, lastName, dayLabel, section, stateConfig } from "@/lib/model";
import { type PersonView, type RaceView, campaignCommittee, latestGifts, pacPath, periodLong, reportsFor, type GiftRow, outsideFor, outsideSpending, moneyTicker, moneyTotals, type TickerItem } from "@/lib/view";
import { ReportButton } from "@/components/tv/widgets";
import { ExtLink } from "@/components/tv/ExtLink";
import { MotionGroup } from "@/components/tv/client/home/ElectionMap";

export function dollars(value: number): string { return formatMoney(Math.round(value)).replace(/\.00$/, ""); }
function GiftName({ row }: { row: GiftRow }) { const path = pacPath(row.committeeId); const text = <span title={row.short === row.name ? undefined : row.name}>{row.short}</span>;
  return path ? <TextLink href={path}>{text}</TextLink> : text; }
export function MoneyView({ person }: { person: PersonView & { funding: FundingBreakdown } }) { const funding = person.funding; const committee = campaignCommittee(person); const reports = reportsFor(person);
  const gifts = latestGifts(person); const outside = outsideFor(person); const top = Math.max(1, ...reports.map((report) => report.receipts)); const ok = funding.status === "ok"; const surname = lastName(person.name);
  return (<PageShell nested crumbs={[{ href: "/finance", label: "Finances" }, { label: person.name }]} title={<>Who gives to {person.name}</>} >
      <section className={`sec${ok ? " grid gap-8 lg:grid-cols-2" : ""}`} aria-label="Where the money came from"> <FundingBlock name={person.name} row={funding} />
        {ok ? (<dl className="grid"><div><dt>Spent</dt><dd className="num tabular-nums">{shortMoney(funding.disbursements ?? 0)}</dd></div><div><dt>Cash left</dt><dd className="num tabular-nums">{shortMoney(funding.cash ?? 0)}</dd></div></dl>) : null}
      </section> {gifts ? (<section className={sectionClasses} aria-labelledby="h-pac"> <SectionHead id="h-pac" title="Groups that gave" />
          <p className="sec-sub">From the report for {periodLong(gifts.start, gifts.end)}.</p> <ul className="p-0 my-4"> {gifts.rows.map((row) => (<li key={`${row.committeeId}-${row.name}`}>
                <span><GiftName row={row} />{row.short === row.name ? null : (<Disclosure className="block muted mt-1" label={<>Full name<span className="sr"> of {row.short}</span></>}>{row.name}</Disclosure>)}</span>
                <b className="num tabular-nums">{dollars(row.total)}</b></li>))} </ul>
          <SourceFooter summary="Sources"><p className="fnote"><ExtLink href={gifts.sourceUrl} icon>{gifts.fileNumber ? `FEC filing ${gifts.fileNumber}` : "FEC filing"}</ExtLink></p></SourceFooter>
        </section>) : null} {reports.length > 0 ? (<Disclosure id="reports" card label={<>Raised in each report</>}> <div className="p-3">
            <div className="flex flex-col gap-2 my-4" role="group" aria-label="Raised in each report"> {reports.map((report) => { const label = periodLong(report.start, report.end);
                return (<div className="grid md:grid-cols-3 gap-3 items-center" key={`${report.start}-${report.end}`}> <div><span>{label}</span></div>
                    <div className="h-3 rounded-ui bg-ctl overflow-hidden" role="img" aria-label={`Raised ${dollars(report.receipts)} in the report for ${label}`}>
                      <span className="block h-full rounded-ui bg-accent" style={{ width: `${((report.receipts / top) * 100).toFixed(1)}%` }} /> </div>
                    <span className="font-bold tabular-nums text-right" title={dollars(report.receipts)}>{shortMoney(report.receipts)}</span></div>); })} </div> <SourceFooter summary="Sources">
              <ul className="my-4 grid">{[...reports].reverse().map((report) => (<li key={report.fileNumber}><ExtLink href={report.sourceUrl} icon>FEC filing {report.fileNumber}</ExtLink></li>))}</ul></SourceFooter></div>
        </Disclosure>) : null} {outside ? (<section className={sectionClasses} aria-labelledby="h-o"> <SectionHead id="h-o" title="Outside groups" />
          <p className="sec-sub">Groups that spent on their own, not money the campaign received.</p> <OutsideMoney name={person.name} amounts={outside} />
          <SourceFooter summary="Sources"><p className="fnote"><ExtLink href={outside.sourceUrl} icon>FEC outside spending</ExtLink></p></SourceFooter> </section>) : null} <p className="page-f">
        <Button variant="primary" href={`/candidates/${person.id}`}>See {surname}’s profile</Button>
        {committee ? (<ExtLink href={`https://www.fec.gov/data/receipts/?committee_id=${committee.committeeId}`} icon>People who gave over $200, on the FEC website</ExtLink>) : null}
        <ReportButton candidateId={person.id} /></p></PageShell>); }
export function MoneyList({ race }: { race: RaceView }) { const outside = outsideSpending(race); return (<>
      <ul className="p-0 my-4 grid md:grid-cols-2 gap-5"> {race.people.map((person) => { const row = person.funding; const ok = row?.status === "ok" && row.receipts != null;
          const top = ok && row ? largestFirst(row)[0] : null; return (<li className="card space-y-3" key={person.id}>
              <p className="flex flex-wrap gap-3 items-center"><TextLink href={`/candidates/${person.id}`}>{person.name}</TextLink> <PartyTag party={person.party} size="sm" /></p>
              {ok && row ? (<><p className="mt-3">Raised <b className="num tabular-nums">{shortMoney(row.receipts ?? 0)}</b>.</p>{top ? <p className="muted">{`${top.amount * 2 > (row.receipts ?? 0) ? "Most" : "The largest share"} came from ${lowerFirst(top.label)}.`}</p> : null}</>) : (<p className="muted">No totals reported to the Federal Election Commission.</p>)}
              {ok && (row?.receipts ?? 0) > 0 ? (<Button variant="secondary" size="sm" href={`/finance/candidates/${person.id}`}>Who gives to {lastName(person.name)}</Button>) : null}</li>); })} </ul>
      {outside.length > 0 ? (<> <h3 className="sub-h">Outside groups</h3> <p className="sec-sub">Groups that spent on their own, not money the campaigns received.</p> <ul className="m-0 p-0 grid gap-3">
            {outside.map((row) => (<li key={row.person.id}><OutsideMoney name={row.person.name} amounts={row} format={shortMoney} /></li>))}
          </ul> <Disclosure className="srcd" label={<>Sources</>}>
            <ul className="my-4 grid">{outside.map((row) => (<li key={row.person.id}><ExtLink href={row.sourceUrl} icon>FEC outside spending, {row.person.name}</ExtLink></li>))}</ul></Disclosure> </>) : null} </>); }

export function FundingBar({ name, row }: { name: string; row: FundingBreakdown; compact?: boolean }) { const parts = largestFirst(row); if (parts.length === 0 || !row.receipts || row.receipts <= 0) return null;
  return (<div className="flex h-8 overflow-hidden gap-1" role="img" aria-label={fundingLabel(name, row)}>
      {parts.map((part) => (<span key={part.key} className={`flex items-center overflow-hidden ${part.className}`} style={{ flexGrow: Number(((part.amount / (row.receipts || 1)) * 1000).toFixed(1)) }} title={`${part.label} ${dollars(part.amount)}`} />))}</div>); }
export function FundingKey({ row, compact }: { row: FundingBreakdown; compact?: boolean }) { const parts = largestFirst(row); if (parts.length === 0) return null;
  return (<ul className={compact ? "grid gap-2 mt-3" : "flex flex-wrap gap-5 mt-4"} aria-label="Where the money came from, largest first">
      {parts.map((part) => (<li key={part.key}><i className={`inline-block w-6 h-4 ${part.className}`} aria-hidden="true" /><span>{part.label}</span><b className="num tabular-nums">{shortMoney(part.amount)}</b></li>))}</ul>); }
export function fundingCoverage(row: FundingBreakdown): string { return `Federal Election Commission totals, ${row.cycle} cycle${row.coverageEnd ? `, through ${dayLabel(row.coverageEnd)}` : ""}`; }
export function FundingBlock({ name, row }: { name: string; row: FundingBreakdown | null }) {
  if (!row || row.status !== "ok" || row.receipts == null) { return (<div className="mt-2"><p className="missing-record">This campaign has reported no totals to the Federal Election Commission (FEC).</p>{row ? (<p className="fnote"><ExtLink href={row.sourceUrl} icon>FEC committee page</ExtLink></p>) : null}</div>); }
  return (<div className="mt-2"> <p className="my-4">Raised <b className="num tabular-nums">{shortMoney(row.receipts)}</b></p>
      {row.receipts > 0 ? (<><FundingKey row={row} /><FundingBar name={name} row={row} /></>) : null}
      <SourceFooter summary="Sources"><p className="fnote"><ExtLink href={row.sourceUrl} icon>{fundingCoverage(row)}</ExtLink></p></SourceFooter></div>); }
const PARTY_LETTER: Record<string, string> = { rep: "R", dem: "D", ind: "I", lib: "L", kp: "KP", wi: "W", oth: "O" };
function moneyParts(text: string) { const [amount, unit] = text.split(" "); return unit ? (<>{amount} <span>{unit}</span></>) : ( amount ); }
function Tick({ item }: { item: TickerItem }) { return (<li className="inline-flex items-baseline gap-2 whitespace-nowrap"> <b>{item.name}</b> <span className={`font-semibold p-3 ${item.party}`}>
        <span aria-hidden="true">{PARTY_LETTER[item.party]}</span> <span className="sr">{item.party === "rep" ? "Republican" : item.party === "dem" ? "Democrat" : ""}</span> </span>
      <span className="muted">{item.race}</span> <span className="font-semibold">{item.text}</span></li>); }
export function HomeMoney() { const state = stateConfig(); const totals = moneyTotals(); const ticker = moneyTicker(); const through = totals.through ? dayLabel(totals.through) : null; const stats = [
    { label: "Raised", value: totals.raised, note: `${totals.campaigns} campaigns` },
    { label: "Spent", value: totals.spent, note: `${Math.round((totals.spent / Math.max(1, totals.raised)) * 100)}% of what they raised` },
    { label: "Cash on hand", value: totals.cash, note: through ? `as of ${through}` : "latest reports" }, { label: "Outside money", value: totals.outside, note: `for or against ${totals.outsideCandidates} candidates`, },
  ]; return (<section className="py-14 bg-band" id="money" aria-labelledby="h-money"> <div className="wrap"> <MotionGroup className="tk flex flex-wrap items-center gap-4 mb-8 card">
        <p className="inline-flex items-center gap-2 flex-none p-3 font-semibold">FEC money</p>
        <div className="belt overflow-hidden min-w-0 flex-1" style={{ ["--n" as string]: ticker.length }} tabIndex={0} role="region" aria-label="Campaign money by candidate"> <div className="belt-track flex w-max">
            {[false, true].map((copy) => (<ul key={String(copy)} className="belt-set flex gap-8 pr-8" role="list" aria-hidden={copy || undefined} inert={copy || undefined}>{ticker.map((item) => (<Tick key={item.key} item={item} />))}</ul>))}</div></div>
      </MotionGroup>
        <SectionLead id="h-money" title="Where the money comes from" more={{ href: section("money").href, label: "See every campaign" }}>Who pays for each {state.name} campaign, what outside groups spend, and what is left in the bank.</SectionLead>
        <StatGrid stats={stats.map(stat => ({ label: stat.label, value: moneyParts(shortMoney(stat.value)), hint: stat.note, }))} /> </div></section>); }

function OutsideMoney({ name, amounts, format = dollars }: {
  name: string; amounts: { support: number; oppose: number }; format?: (value: number) => string;
}) {
  return <><p>For {name}: <b className="num tabular-nums">{format(amounts.support)}</b></p>
    <p>Against {name}: <b className="num tabular-nums">{format(amounts.oppose)}</b></p></>;
}
