import { TextLink } from "@/components/ui/TextLink";
import { Button } from "@/components/ui";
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
      <ul className="mlist [list-style:none] p-0 [margin:12px_0_0] grid grid-cols-[minmax(0,_1fr)] gap-0 [border-top:1px_solid_var(--border)]">
        {race.people.map((person) => {
          const row = person.funding;
          const ok = row?.status === "ok" && row.receipts != null;
          const top = ok && row ? largestFirst(row)[0] : null;
          return (
            <li key={person.id}>
              <p className="ml-h">
                <TextLink href={`/candidates/${person.id}`}>{person.name}</TextLink> <PartyTag party={person.party} size="sm" />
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
          <Sub className="sub-h text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">Outside groups</Sub>
          <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">Groups that spent on their own, not money the campaigns received.</p>
          <ul className="outlist [list-style:none] m-0 p-0 grid gap-[12px]">
            {outside.map((row) => (
              <li key={row.person.id}>
                <p className="outl [margin:4px_0_0]">For {row.person.name}: <b className="num tabular-nums">{shortMoney(row.support)}</b></p>
                <p className="outl [margin:4px_0_0]">Against {row.person.name}: <b className="num tabular-nums">{shortMoney(row.oppose)}</b></p>
              </li>
            ))}
          </ul>
          <details className="srcd max-w-[none]">
            <summary>Sources</summary>
            <ul className="srcl-list [list-style:none] p-[0] [margin:4px_0_0] grid gap-[0]">
              {outside.map((row) => (
                <li key={row.person.id}>
                  <ExtLink className="xl" href={row.sourceUrl} icon>FEC outside spending, {row.person.name}</ExtLink>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : null}
    </>
  );
}
