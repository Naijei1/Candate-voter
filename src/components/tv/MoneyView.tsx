import { TextLink } from "@/components/ui/TextLink";
import { sectionClasses } from "@/components/page/Section";
import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import { Button } from "@/components/ui";
import type { FundingBreakdown } from "@/lib/finance/breakdown";
import { formatMoney, shortMoney } from "@/lib/finance/model";
import { lastName } from "@/lib/tv/party";
import type { PersonView } from "@/lib/tv/people";
import { campaignCommittee, latestGifts, pacPath, periodLong, reportsFor, type GiftRow } from "@/lib/tv/money";
import { outsideFor } from "@/lib/tv/race-extra";
import { ReportButton } from "./client/Report";
import { SectionHead } from "@/components/ui/Guide";
import { ExtLink } from "./ExtLink";
import { FundingBlock } from "./Funding";

export function dollars(value: number): string {
  return formatMoney(Math.round(value)).replace(/\.00$/, "");
}

function GiftName({ row }: { row: GiftRow }) {
  const path = pacPath(row.committeeId);
  const text = <span title={row.short === row.name ? undefined : row.name}>{row.short}</span>;
  return path ? <TextLink href={path}>{text}</TextLink> : text;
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
    <PageShell nested
      crumbs={[{ href: "/", label: "Home" }, { href: "/finance", label: "Finances" }, { label: person.name }]}
      title={<>Who gives to {person.name}</>}
    >

      <section className={`sec [margin-top:var(--sec-gap)]${ok ? " mv-top grid grid-cols-[minmax(0,_2fr)_minmax(0,_1fr)] [gap:24px_48px] [align-items:start] [@media(max-width:760px)]:grid-cols-[1fr]" : ""}`} aria-label="Where the money came from">
        <FundingBlock name={person.name} row={funding} />
        {ok ? (
          <dl className="mv-st grid gap-[0] [border-top:1px_solid_var(--border)]">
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
          <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">From the report for {periodLong(gifts.start, gifts.end)}.</p>
          <ul className="glist [list-style:none] p-0 [margin:12px_0_0] [border-top:1px_solid_var(--line)]">
            {gifts.rows.map((row) => (
              <li key={`${row.committeeId}-${row.name}`}>
                <span className="gn">
                  <GiftName row={row} />
                  {row.short === row.name ? null : (
                    <details className="fullnm block text-[16px] text-(--ink-2) mt-[2px]">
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
          <SourceFooter summary="Sources">
            <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
              <ExtLink className="xl" href={gifts.sourceUrl} icon>
                {gifts.fileNumber ? `FEC filing ${gifts.fileNumber}` : "FEC filing"}
              </ExtLink>
            </p>
          </SourceFooter>
        </section>
      ) : null}

      {reports.length > 0 ? (
        <details className="disc [border:1px_solid_var(--line)] rounded-card [background:var(--band)]" id="reports">
          <summary>
            <span className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">Raised in each report</span>
          </summary>
          <div className="[padding:0_16px_16px]">
            <div className="bars flex flex-col gap-[10px] fbars [margin:8px_0_16px] max-w-[none]" role="group" aria-label="Raised in each report">
              {reports.map((report) => {
                const label = periodLong(report.start, report.end);
                return (
                  <div className="brow grid grid-cols-[minmax(0,_1.3fr)_2fr_5.5em] gap-[12px] items-center text-[16px]" key={`${report.start}-${report.end}`}>
                    <div className="who">
                      <span>{label}</span>
                    </div>
                    <div className="track h-[12px] [background:var(--band)] rounded-ui overflow-hidden" role="img" aria-label={`Raised ${dollars(report.receipts)} in the report for ${label}`}>
                      <span className="fill block h-full [background:var(--map-on)] rounded-ui" style={{ width: `${((report.receipts / top) * 100).toFixed(1)}%` }} />
                    </div>
                    <span className="val font-bold tabular-nums text-right" title={dollars(report.receipts)}>
                      {shortMoney(report.receipts)}
                    </span>
                  </div>
                );
              })}
            </div>
            <SourceFooter summary="Sources">
              <ul className="srcl-list [list-style:none] p-[0] [margin:4px_0_0] grid gap-[0]">
                {[...reports].reverse().map((report) => (
                  <li key={report.fileNumber}>
                    <ExtLink className="xl" href={report.sourceUrl} icon>
                      FEC filing {report.fileNumber}
                    </ExtLink>
                  </li>
                ))}
              </ul>
            </SourceFooter>
          </div>
        </details>
      ) : null}

      {outside ? (
        <section className={sectionClasses} aria-labelledby="h-o">
          <SectionHead id="h-o" title="Outside groups" />
          <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">Groups that spent on their own, not money the campaign received.</p>
          <p className="outl [margin:4px_0_0]">
            For {person.name}: <b className="num tabular-nums">{dollars(outside.support)}</b>
          </p>
          <p className="outl [margin:4px_0_0]">
            Against {person.name}: <b className="num tabular-nums">{dollars(outside.oppose)}</b>
          </p>
          <SourceFooter summary="Sources">
            <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
              <ExtLink className="xl" href={outside.sourceUrl} icon>
                FEC outside spending
              </ExtLink>
            </p>
          </SourceFooter>
        </section>
      ) : null}

      <p className="page-f flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        <Button variant="primary" href={`/candidates/${person.id}`}>
          See {surname}’s profile
        </Button>
        {committee ? (
          <ExtLink className="xl" href={`https://www.fec.gov/data/receipts/?committee_id=${committee.committeeId}`} icon>
            People who gave over $200, on the FEC website
          </ExtLink>
        ) : null}
        <ReportButton candidateId={person.id} />
      </p>
    </PageShell>
  );
}
