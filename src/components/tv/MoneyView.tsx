import { Button } from "@/components/ui";
import Link from "next/link";
import type { FundingBreakdown } from "@/lib/finance/breakdown";
import { formatMoney, shortMoney } from "@/lib/finance/model";
import { lastName } from "@/lib/tv/party";
import type { PersonView } from "@/lib/tv/people";
import { campaignCommittee, latestGifts, pacPath, periodLong, reportsFor, type GiftRow } from "@/lib/tv/money";
import { outsideFor } from "@/lib/tv/race-extra";
import { ReportButton } from "./client/Report";
import { Crumbs, SectionHead } from "@/components/ui/Guide";
import { ExtLink } from "./ExtLink";
import { FundingBlock } from "./Funding";

export function dollars(value: number): string {
  return formatMoney(Math.round(value)).replace(/\.00$/, "");
}

function GiftName({ row }: { row: GiftRow }) {
  const path = pacPath(row.committeeId);
  const text = <span title={row.short === row.name ? undefined : row.name}>{row.short}</span>;
  return path ? <Link href={path}>{text}</Link> : text;
}

export function MoneyView({ person }: { person: PersonView & { funding: FundingBreakdown } }) {
  const funding = person.funding;
  const committee = campaignCommittee(person);
  const reports = reportsFor(person);
  const gifts = latestGifts(person);
  const outside = outsideFor(person);
  const top = Math.max(1, ...reports.map((report) => report.receipts));
  const ok = funding.status === "ok";
  const surname = lastName(person.name);

  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <Crumbs items={[{ href: "/", label: "Home" }, { href: "/finance", label: "Finances" }, { label: person.name }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">Who gives to {person.name}</h1>

      <section className={`sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]${ok ? " mv-top grid grid-cols-[minmax(0,_2fr)_minmax(0,_1fr)] [gap:24px_48px] [align-items:start] [@media(max-width:760px)]:grid-cols-[1fr]" : ""}`} aria-label="Where the money came from">
        <FundingBlock name={person.name} row={funding} />
        {ok ? (
          <dl className="mv-st [&_>_div]:[padding:14px_0] [&_>_div]:[border-bottom:1px_solid_var(--border)] [&_dt]:text-[14px] [&_dt]:text-(--text-muted) [&_dd]:[margin:4px_0_0] [&_dd]:[font:700_28px/1.1_var(--serif)] [&_dd]:text-(--cream) grid gap-[0] [border-top:1px_solid_var(--border)]">
            <div>
              <dt>Spent</dt>
              <dd className="num tabular-nums">{shortMoney(funding.disbursements ?? 0)}</dd>
            </div>
            <div>
              <dt>Cash left</dt>
              <dd className="num tabular-nums">{shortMoney(funding.cash ?? 0)}</dd>
            </div>
          </dl>
        ) : null}
      </section>

      {gifts ? (
        <section className={sectionClasses} aria-labelledby="h-pac">
          <SectionHead id="h-pac" title="Groups that gave" />
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">From the report for {periodLong(gifts.start, gifts.end)}.</p>
          <ul className="glist [list-style:none] p-0 [margin:12px_0_0] [border-top:1px_solid_var(--line)] [&_li]:flex [&_li]:justify-between [&_li]:items-start [&_li]:gap-[16px] [&_li]:[padding:12px_0] [&_li]:[border-bottom:1px_solid_var(--line)] [&_.gn]:flex [&_.gn]:flex-col [&_.gn]:gap-[2px] [&_.gn]:min-w-0 [&_.gn]:[overflow-wrap:anywhere] [&_.gn_a]:min-h-[44px] [&_.gn_a]:inline-flex [&_.gn_a]:items-center [&_.gn_.muted]:text-[16px] [&_>_li_>_b]:flex-none [&_>_li_>_b]:whitespace-nowrap [&_>_li_>_b]:pt-[10px] [&_li]:max-w-[none]">
            {gifts.rows.map((row) => (
              <li key={`${row.committeeId}-${row.name}`}>
                <span className="gn">
                  <GiftName row={row} />
                  {row.short === row.name ? null : (
                    <details className="fullnm block text-[16px] text-(--ink-2) mt-[2px] [&_summary]:cursor-pointer [&_summary]:underline [&_summary]:min-h-[44px] [&_summary]:flex [&_summary]:items-center">
                      <summary>
                        Full name<span className="sr"> of {row.short}</span>
                      </summary>
                      {row.name}
                    </details>
                  )}
                </span>
                <b className="num tabular-nums">{dollars(row.total)}</b>
              </li>
            ))}
          </ul>
          <details className={srcdClasses}>
            <summary>Sources</summary>
            <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
              <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={gifts.sourceUrl} icon>
                {gifts.fileNumber ? `FEC filing ${gifts.fileNumber}` : "FEC filing"}
              </ExtLink>
            </p>
          </details>
        </section>
      ) : null}

      {reports.length > 0 ? (
        <details className="disc [border:1px_solid_var(--line)] rounded-[12px] [background:var(--band)] [&_>_summary]:cursor-pointer [&_>_summary]:[list-style:none] [&_>_summary]:flex [&_>_summary]:items-center [&_>_summary]:justify-between [&_>_summary]:min-h-[48px] [&_>_summary]:[padding:0_16px] [&_.sec-t]:m-0 [&_.sec-t]:[border:0]! [&_.sec-t]:p-0! [&_.sec-t]:text-[18px] [details&]:[background:none] [details&]:[border:0] [details&]:[border-top:1px_solid_var(--border)] [details&]:rounded-none [details&:last-of-type]:[border-bottom:1px_solid_var(--border)] [details&_>_summary]:[padding-inline:0]" id="reports">
          <summary>
            <span className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">Raised in each report</span>
          </summary>
          <div className="[padding:0_16px_16px]">
            <div className="bars flex flex-col gap-[10px] fbars [margin:8px_0_16px] [@media(min-width:1100px)]:max-w-[none] max-w-[none]" role="group" aria-label="Raised in each report">
              {reports.map((report) => {
                const label = periodLong(report.start, report.end);
                return (
                  <div className="brow grid grid-cols-[minmax(0,_1.3fr)_2fr_5.5em] gap-[12px] items-center text-[16px] [&_.who]:flex [&_.who]:gap-[8px] [&_.who]:items-center [&_.who]:min-w-0 [&_.who_a]:text-(--ink) [&_.who_a]:overflow-hidden [&_.who_a]:[text-overflow:ellipsis] [&_.who_a]:whitespace-nowrap [@media(max-width:760px)]:grid-cols-[1fr_auto] [@media(max-width:760px)]:[&_.track]:[grid-column:1_/_-1] [@media(max-width:760px)]:[&_.track]:[grid-row:2]" key={`${report.start}-${report.end}`}>
                    <div className="who">
                      <span>{label}</span>
                    </div>
                    <div className="track h-[12px] [background:var(--band)] rounded-[999px] overflow-hidden" role="img" aria-label={`Raised ${dollars(report.receipts)} in the report for ${label}`}>
                      <span className="fill block h-full [background:var(--map-on)] rounded-[999px]" style={{ width: `${((report.receipts / top) * 100).toFixed(1)}%` }} />
                    </div>
                    <span className="val font-bold tabular-nums text-right" title={dollars(report.receipts)}>
                      {shortMoney(report.receipts)}
                    </span>
                  </div>
                );
              })}
            </div>
            <details className={srcdClasses}>
              <summary>Sources</summary>
              <ul className="srcl-list [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:gap-[6px] [list-style:none] p-[0] [margin:4px_0_0] grid gap-[0]">
                {[...reports].reverse().map((report) => (
                  <li key={report.fileNumber}>
                    <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={report.sourceUrl} icon>
                      FEC filing {report.fileNumber}
                    </ExtLink>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </details>
      ) : null}

      {outside ? (
        <section className={sectionClasses} aria-labelledby="h-o">
          <SectionHead id="h-o" title="Outside groups" />
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">Groups that spent on their own, not money the campaign received.</p>
          <p className="outl [margin:4px_0_0] [&_.num]:font-bold">
            For {person.name}: <b className="num tabular-nums">{dollars(outside.support)}</b>
          </p>
          <p className="outl [margin:4px_0_0] [&_.num]:font-bold">
            Against {person.name}: <b className="num tabular-nums">{dollars(outside.oppose)}</b>
          </p>
          <details className={srcdClasses}>
            <summary>Sources</summary>
            <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
              <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={outside.sourceUrl} icon>
                FEC outside spending
              </ExtLink>
            </p>
          </details>
        </section>
      ) : null}

      <p className="page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        <Button variant="primary" href={`/candidates/${person.id}`}>
          See {surname}’s profile
        </Button>
        {committee ? (
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={`https://www.fec.gov/data/receipts/?committee_id=${committee.committeeId}`} icon>
            People who gave over $200, on the FEC website
          </ExtLink>
        ) : null}
        <ReportButton candidateId={person.id} />
      </p>
    </div>
  );
}

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]",
].join(" ");

const srcdClasses = [
  "srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px]",
  "[&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none]",
].join(" ");
