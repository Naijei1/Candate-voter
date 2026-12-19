import { Button } from "@/components/ui";
import Link from "next/link";
import { shortMoney } from "@/lib/finance/model";
import { lastName } from "@/lib/tv/party";
import type { RaceView } from "@/lib/tv/people";
import { outsideSpending } from "@/lib/tv/race-extra";
import { PartyTag } from "@/components/ui/Guide";
import { ExtLink } from "./ExtLink";
import { largestFirst, lowerFirst } from "./Funding";

export function MoneyList({ race, level = 3 }: { race: RaceView; level?: 3 | 4 }) {
  const outside = outsideSpending(race);
  const Sub = level === 3 ? "h3" : "h4";
  return (
    <>
      <ul className="mlist [list-style:none] p-0 [margin:12px_0_0] grid [&_li]:[border:0] [&_li]:rounded-none [&_li]:[background:none] [&_li]:grid [&_li]:[align-content:start] [&_p]:m-0 [&_p]:text-[16px] [&_p]:leading-[1.45] [&_.ml-h]:flex [&_.ml-h]:flex-wrap [&_.ml-h]:[gap:6px_10px] [&_.ml-h]:items-center [&_.ml-h_a]:font-bold [&_.ml-h_a]:text-(--ink) [&_.ml-h_a]:min-h-[44px] [&_.ml-h_a]:inline-flex [&_.ml-h_a]:items-center [&_.ui-btn]:[justify-self:start] [&_.ui-btn]:min-h-[44px] [&_li]:max-w-[none] grid-cols-[minmax(0,_1fr)] [&_li]:gap-[4px] [&_li]:[padding:12px_0] [&_.ml-h_a]:text-[18px] [&_.ui-btn]:mt-[4px] [@media(min-width:761px)]:[&_li]:grid-cols-[minmax(0,_1.8fr)_minmax(0,_1fr)_minmax(0,_1.4fr)_13rem] [@media(min-width:761px)]:[&_li]:items-center [@media(min-width:761px)]:[&_li]:[column-gap:20px] [@media(min-width:761px)]:[&_li_>_.ml-a.none]:[grid-column:2_/_4] [@media(min-width:761px)]:[&_.ui-btn]:[grid-column:4] [@media(min-width:761px)]:[&_.ui-btn]:[justify-self:end] [@media(min-width:761px)]:[&_.ui-btn]:m-0 [@media(min-width:761px)]:[&_p]:text-[16px] gap-0 [border-top:1px_solid_var(--border)] [&_li]:[border-bottom:1px_solid_var(--border)] [&_li]:[box-shadow:none]">
        {race.people.map((person) => {
          const row = person.funding;
          const ok = row?.status === "ok" && row.receipts != null;
          const top = ok && row ? largestFirst(row)[0] : null;
          return (
            <li key={person.id}>
              <p className="ml-h">
                <Link href={`/candidates/${person.id}`}>{person.name}</Link> <PartyTag party={person.party} size="sm" />
              </p>
              {ok && row ? (
                <>
                  <p className="ml-a">Raised <b className="num tabular-nums">{shortMoney(row.receipts ?? 0)}</b>.</p>
                  {top ? <p className="ml-s">{`${top.amount * 2 > (row.receipts ?? 0) ? "Most" : "The largest share"} came from ${lowerFirst(top.label)}.`}</p> : null}
                </>
              ) : (
                <p className="ml-a none text-(--ink-2) italic">No totals reported to the Federal Election Commission.</p>
              )}
              {ok && (row?.receipts ?? 0) > 0 ? (
                <Button variant="secondary" size="sm" href={`/finance/candidates/${person.id}`}>
                  Who gives to {lastName(person.name)}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {outside.length > 0 ? (
        <>
          <Sub className="sub-h [&:first-child]:mt-0 text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">Outside groups</Sub>
          <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">Groups that spent on their own, not money the campaigns received.</p>
          <ul className="outlist [list-style:none] m-0 p-0 grid gap-[12px] [&_li]:max-w-[none]">
            {outside.map((row) => (
              <li key={row.person.id}>
                <p className="outl [margin:4px_0_0] [&_.num]:font-bold">For {row.person.name}: <b className="num tabular-nums">{shortMoney(row.support)}</b></p>
                <p className="outl [margin:4px_0_0] [&_.num]:font-bold">Against {row.person.name}: <b className="num tabular-nums">{shortMoney(row.oppose)}</b></p>
              </li>
            ))}
          </ul>
          <details className="srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none]">
            <summary>Sources</summary>
            <ul className="srcl-list [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:gap-[6px] [list-style:none] p-[0] [margin:4px_0_0] grid gap-[0]">
              {outside.map((row) => (
                <li key={row.person.id}>
                  <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={row.sourceUrl} icon>FEC outside spending, {row.person.name}</ExtLink>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : null}
    </>
  );
}
