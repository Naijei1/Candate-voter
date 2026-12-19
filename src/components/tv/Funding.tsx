import { FUNDING_PARTS, type FundingBreakdown, type FundingPart } from "@/lib/finance/breakdown";
import { dayLabel } from "@/lib/format";
import { formatMoney, shortMoney } from "@/lib/finance/model";
import { ExtLink } from "./ExtLink";

const PLAIN_SOURCE: Record<FundingPart, string> = {
  individuals: "Individual people",
  committees: "Political action committees (PACs) and other groups",
  self: "The candidate’s own money",
  other: "Loans, transfers and refunds",
};

function wholeDollars(value: number): string {
  return formatMoney(Math.round(value)).replace(/\.00$/, "");
}

export function largestFirst(row: FundingBreakdown): Array<{ key: FundingPart; label: string; className: string; amount: number }> {
  return FUNDING_PARTS.map((part) => ({ key: part.key, label: PLAIN_SOURCE[part.key], className: part.className, amount: row[part.key] ?? 0 }))
    .filter((part) => part.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

export function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function fundingLabel(name: string, row: FundingBreakdown): string {
  const parts = largestFirst(row).map((part) => `${lowerFirst(part.label)} ${shortMoney(part.amount)}`);
  return `${name} raised ${shortMoney(row.receipts ?? 0)}: ${parts.join(", ")}.`;
}

export function FundingBar({ name, row }: { name: string; row: FundingBreakdown; compact?: boolean }) {
  const parts = largestFirst(row);
  if (parts.length === 0 || !row.receipts || row.receipts <= 0) return null;
  return (
    <div className="fbar flex h-[30px] [border:0] rounded-[6px] overflow-hidden text-(--ink) [background:var(--surface)] gap-[2px]" role="img" aria-label={fundingLabel(name, row)}>
      {parts.map((part) => (
        <span key={part.key} className={`fseg [&_+_.fseg]:[border-left:2px_solid_var(--surface)] flex items-center min-w-[4px] overflow-hidden [border-left:0]! [&.s-i]:[background:var(--b-i)] [&.s-c]:[background:var(--b-c)] [&.s-s]:[background:var(--b-s)] [&.s-o]:[background:repeating-linear-gradient(135deg,_var(--b-hatch)_0_2px,_transparent_2px_6px)] [&.s-o]:[box-shadow:inset_0_0_0_1.5px_var(--b-hatch)] ${part.className}`} style={{ flexGrow: Number(((part.amount / (row.receipts || 1)) * 1000).toFixed(1)) }} title={`${part.label} ${wholeDollars(part.amount)}`} />
      ))}
    </div>
  );
}

export function FundingKey({ row, compact }: { row: FundingBreakdown; compact?: boolean }) {
  const parts = largestFirst(row);
  if (parts.length === 0) return null;
  return (
    <ul className={compact ? "fleg [list-style:none] [margin:10px_0_0] p-0 flex flex-wrap [gap:6px_18px] text-[16px] text-(--ink) [&_li]:flex [&_li]:items-center [&_li]:gap-[8px] [&_li]:max-w-[none] [&.v]:grid [&.v]:grid-cols-[1fr] [&.v]:gap-[6px] [&.v_li]:grid [&.v_li]:grid-cols-[20px_1fr_auto] [&.fk]:mt-[6px] [&.fk]:text-[14px] [&.fk]:gap-[2px] [@media(max-width:760px)]:[&.fk_li]:grid-cols-[20px_minmax(0,_1fr)] [@media(max-width:760px)]:[&.fk_li]:[column-gap:8px] [@media(max-width:760px)]:[&.fk_li]:[align-items:start] [@media(max-width:760px)]:[&.fk_li]:[overflow-wrap:normal] [@media(max-width:760px)]:[&.fk_li]:[word-break:normal] [@media(max-width:760px)]:[&.fk_li]:[hyphens:manual] [@media(max-width:760px)]:[&.fk_li_.num]:[grid-column:2] [@media(max-width:760px)]:[&.fk_li_>_i]:mt-[3px] [&.v_li]:[column-gap:8px] [&.v_li]:[align-items:start] v fk" : "fleg [list-style:none] [margin:10px_0_0] p-0 flex flex-wrap [gap:6px_18px] text-[16px] text-(--ink) [&_li]:flex [&_li]:items-center [&_li]:gap-[8px] [&_li]:max-w-[none] [&.v]:grid [&.v]:grid-cols-[1fr] [&.v]:gap-[6px] [&.v_li]:grid [&.v_li]:grid-cols-[20px_1fr_auto] [&.fk]:mt-[6px] [&.fk]:text-[14px] [&.fk]:gap-[2px] [@media(max-width:760px)]:[&.fk_li]:grid-cols-[20px_minmax(0,_1fr)] [@media(max-width:760px)]:[&.fk_li]:[column-gap:8px] [@media(max-width:760px)]:[&.fk_li]:[align-items:start] [@media(max-width:760px)]:[&.fk_li]:[overflow-wrap:normal] [@media(max-width:760px)]:[&.fk_li]:[word-break:normal] [@media(max-width:760px)]:[&.fk_li]:[hyphens:manual] [@media(max-width:760px)]:[&.fk_li_.num]:[grid-column:2] [@media(max-width:760px)]:[&.fk_li_>_i]:mt-[3px] [&.v_li]:[column-gap:8px] [&.v_li]:[align-items:start] v"} aria-label="Where the money came from, largest first">
      {parts.map((part) => (
        <li key={part.key}>
          <i className={`fsw inline-block text-(--ink) [&.s-i]:[background:var(--b-i)] [&.s-c]:[background:var(--b-c)] [&.s-s]:[background:var(--b-s)] [&.s-o]:[background:repeating-linear-gradient(135deg,_var(--b-hatch)_0_2px,_transparent_2px_6px)] [&.s-o]:[box-shadow:inset_0_0_0_1.5px_var(--b-hatch)] [border:0] w-[22px] h-[14px] rounded-[3px] [background-color:var(--surface)] [&.s-o]:[border:0] ${part.className}`} aria-hidden="true" />
          <span>{part.label}</span>
          <b className="num tabular-nums">{shortMoney(part.amount)}</b>
        </li>
      ))}
    </ul>
  );
}

export function fundingCoverage(row: FundingBreakdown): string {
  return `Federal Election Commission totals, ${row.cycle} cycle${row.coverageEnd ? `, through ${dayLabel(row.coverageEnd)}` : ""}`;
}

export function FundingBlock({ name, row }: { name: string; row: FundingBreakdown | null }) {
  if (!row || row.status !== "ok" || row.receipts == null) {
    return (
      <div className="fec mt-[8px] [&_.fleg]:mt-[8px] max-w-[none]">
        <p className="none text-(--ink-2) italic">This campaign has reported no totals to the Federal Election Commission (FEC).</p>
        {row ? (
          <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={row.sourceUrl} icon>
              FEC committee page
            </ExtLink>
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className="fec mt-[8px] [&_.fleg]:mt-[8px] max-w-[none]">
      <p className="ftot [margin:0_0_6px] text-[18px] [&_b]:text-[22px] [&_b]:[font-family:var(--serif)]">
        Raised <b className="num tabular-nums">{shortMoney(row.receipts)}</b>
      </p>
      {row.receipts > 0 ? (
        <>
          <FundingKey row={row} />
          <FundingBar name={name} row={row} />
        </>
      ) : null}
      <details className="srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none]">
        <summary>Sources</summary>
        <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={row.sourceUrl} icon>
            {fundingCoverage(row)}
          </ExtLink>
        </p>
      </details>
    </div>
  );
}
