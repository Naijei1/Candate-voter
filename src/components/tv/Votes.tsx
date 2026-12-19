import { dayLabel } from "@/lib/format";
import type { ProfileVote } from "@/lib/site/profiles";
import { ExtLink } from "./ExtLink";

function voteWord(vote: string): string {
  if (/^(yea|aye|yes)$/i.test(vote)) return "Yes";
  if (/^(nay|no)$/i.test(vote)) return "No";
  if (/not voting/i.test(vote)) return "Did not vote";
  return vote;
}

function shortTitle(title: string): string {
  if (title.length <= 90) return title;
  const cut = title.slice(0, 90);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

function VoteTable({ votes }: { votes: readonly ProfileVote[] }) {
  return (
    <div className="tscroll overflow-x-auto [@media(max-width:760px)]:[&:not(.at-end)]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_48px),_transparent)] [@media(max-width:760px)]:[&:not(.at-end)]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_48px),_transparent)]" role="region" aria-label="House votes" tabIndex={0}>
      <table className="tbl w-full [border-collapse:collapse] text-[16px] [&_th]:text-left [&_th]:[padding:12px_12px_12px_0] [&_th]:[border-bottom:1px_solid_var(--line)] [&_th]:[vertical-align:top] [&_td]:text-left [&_td]:[padding:12px_12px_12px_0] [&_td]:[border-bottom:1px_solid_var(--line)] [&_td]:[vertical-align:top] [&_thead_th]:text-[16px] [&_thead_th]:text-(--ink-2) [&_thead_th]:font-bold [&_thead_th]:[border-bottom:2px_solid_var(--line-2)] [&_tbody_th]:font-semibold [&_.r]:text-right [&_.r]:pr-0 [&_.r]:pl-[16px] [&_.r_+_:is(th,_td)]:pl-[24px] [&_thead_th.r]:whitespace-nowrap [&_td.r]:tabular-nums [&_td.r]:whitespace-nowrap [&_.ptag]:mr-[6px] [@media(max-width:760px)]:text-[16px] [&_.ui-btn--sm]:min-h-[44px] [&_.ui-btn--sm]:whitespace-nowrap [@media(max-width:600px)]:[&_.ui-btn--sm]:[padding:0_10px] [@media(max-width:600px)]:[&_.ui-btn--sm]:text-[16px]">
        <thead><tr><th scope="col">Date</th><th scope="col">Bill</th><th scope="col">Vote</th></tr></thead>
        <tbody>
          {votes.map((vote) => (
            <tr key={`${vote.roll}-${vote.date}`}>
              <td className="num tabular-nums nowrap whitespace-nowrap">{dayLabel(vote.date)}</td>
              <td>
                <ExtLink href={vote.sourceUrl}>{vote.bill}</ExtLink>
                <span className="vt block text-[16px] text-(--ink-2) leading-[1.4] mt-[2px]" title={vote.title.length >90 ? vote.title : undefined}>{shortTitle(vote.title)}</span>
              </td>
              <td className="nowrap whitespace-nowrap"><b>{voteWord(vote.vote)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VoteRecord({ votes, first = 4, more = true }: { votes: readonly ProfileVote[]; first?: number; more?: boolean }) {
  const sorted = [...votes].sort((a, b) => b.date.localeCompare(a.date) || b.roll - a.roll);
  const head = sorted.slice(0, first);
  const rest = sorted.slice(first);
  return (
    <>
      <VoteTable votes={head} />
      {more && rest.length > 0 ? (
        <details className="more-v [&_summary]:cursor-pointer [&_summary]:font-semibold [&_summary]:text-(--link) [&_summary]:min-h-[44px] [&_summary]:flex [&_summary]:items-center"><summary>Show all {sorted.length} votes</summary><VoteTable votes={rest} /></details>
      ) : null}
    </>
  );
}
