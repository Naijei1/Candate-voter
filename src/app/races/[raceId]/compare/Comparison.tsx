import { Button, DropdownMenu } from "@/components/ui";
import Link from "next/link";
import { ReactNode } from "react";
import { ReportButton } from "@/components/tv/client/Report";
import { Crumbs, Face, PartyTag, WonTag } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { FundingBar, fundingCoverage, FundingKey } from "@/components/tv/Funding";
import { Icon } from "@/components/ui/Icon";
import { formatMoney, shortMoney } from "@/lib/finance/model";
import { dayLabel } from "@/lib/format";
import { profileFor } from "@/lib/site/profiles";
import { stanceIssues, type Stance } from "@/lib/site/stances";
import { stateConfig } from "@/lib/states";
import { MY_RACES_CRUMB } from "@/lib/tv/nav";
import { newsForRace } from "@/lib/tv/news";
import { lastName } from "@/lib/tv/party";
import { backgroundParts, isHouseVote, voteChoice, stanceFor, type PersonView, type RaceView } from "@/lib/tv/people";
import { outsideFor, recordNote } from "@/lib/tv/race-extra";
import { isWinner } from "@/lib/tv/results-gate";

function compareHref(race: RaceView, a: string, b: string): string {
  return `/races/${race.raceId}/compare?a=${a}&b=${b}`;
}

function StanceCell({ stance }: { stance: Stance }) {
  const vote = isHouseVote(stance) ? voteChoice(stance.text) : null;
  return (
    <>
      <p className={partyClasses}>
        {isHouseVote(stance) ? (
          <>
            <span className="vtag inline-block text-[14px] font-bold [padding:2px_8px] rounded-[12px] [background:var(--band)] [border-left:4px_solid_var(--navy)] mb-[4px] [border:1px_solid_var(--line)]">House vote</span>{" "}
          </>
        ) : null}
        {stance.text}
      </p>
      <p className="pm mt-[6px]! flex flex-wrap [gap:4px_8px] items-center text-[14px] text-(--ink-2) [&_time]:whitespace-nowrap">
        <time dateTime={stance.sourceDate}>{dayLabel(stance.sourceDate)}</time>{" "}
        <ExtLink className="schip inline-flex items-center [border:1px_solid_var(--line-2)] rounded-[999px] text-[14px] font-semibold no-underline [background:var(--bg)] max-w-[100%] [@media(max-width:760px)]:text-[14px] [@media(max-width:760px)]:[padding:0_8px] [@media(max-width:760px)]:gap-[3px] [@media(max-width:760px)]:[&_.xs]:w-[12px] [@media(max-width:760px)]:[&_.xs]:h-[12px] min-w-0 [&_.lb]:min-w-0 [&_.xs]:flex-none [white-space:normal] [overflow:visible] h-auto min-h-[32px] [padding:4px_10px] text-left leading-[1.3] [&_.lb]:[overflow:visible] [&_.lb]:[text-overflow:clip]" href={stance.sourceUrl} icon>
          <span className="lb">{stance.sourceName}</span>
        </ExtLink>
      </p>
      {vote ? <span className="hint block mt-[6px] text-[16px] text-(--ink-2) [&_a]:text-(--ink-2)">Vote: {vote}</span> : null}
    </>
  );
}

function Background({ person }: { person: PersonView }) {
  const parts = backgroundParts(person);
  if (parts.length === 0) return <span className="none text-(--ink-2) italic">Not in our records</span>;
  return (
    <>
      {parts.map((part, index) => (
        <p className={partyClasses} key={index}>
          {part.says ? <span className="text-(--ink-2) font-semibold">The campaign says:</span> : null}
          {part.says ? " " : null}
          {part.text}
          {part.muted ? (
            <>
              {" "}
              <span className="muted text-(--ink-2)">{part.muted}</span>
            </>
          ) : null}
        </p>
      ))}
    </>
  );
}

function Row({ label, pair, cell }: { label: string; pair: [PersonView, PersonView]; cell: (person: PersonView) => ReactNode }) {
  return (
    <div className={crowClasses}>
      <div className="ck font-bold text-(--ink-2) text-[16px] [@media(max-width:760px)]:text-[16px] [@media(max-width:760px)]:text-(--ink)">{label}</div>
      {pair.map((person) => (
        <div className="cv text-[16px] [&_p]:m-0 [@media(max-width:760px)]:[padding:8px_10px] [@media(max-width:760px)]:[background:var(--band)] [@media(max-width:760px)]:rounded-[12px] [@media(max-width:760px)]:text-[16px] [@media(max-width:760px)]:[overflow-wrap:anywhere] rounded-[12px]" key={person.id}>
          <span className="cn hidden [@media(max-width:760px)]:block [@media(max-width:760px)]:text-[14px] [@media(max-width:760px)]:font-bold [@media(max-width:760px)]:text-(--ink-2) [@media(max-width:760px)]:mb-[2px]">{lastName(person.name)}</span>
          {cell(person)}
        </div>
      ))}
    </div>
  );
}

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="cblk mt-[48px] [@media(max-width:760px)]:[&_.sec-t]:mt-[24px] [body:has(.crumbs,_.page-root)_&_.sec-t]:[border-left:0] [body:has(.crumbs,_.page-root)_&_.sec-t]:pl-0 [&_>_details_>_summary]:cursor-pointer [&_>_details_>_summary]:[list-style:none] [&_>_details_>_summary]:flex [&_>_details_>_summary]:items-center [&_>_details_>_summary]:justify-between [&_>_details_>_summary]:min-h-[44px] [&_.sec-t]:mb-0" id={id} aria-labelledby={`${id}-h`}>
      <h2 className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm" id={`${id}-h`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function money(value: number | null | undefined): string {
  return value == null ? "—" : shortMoney(value);
}

function Swap({ race, person, other, side }: { race: RaceView; person: PersonView; other: PersonView; side: "a" | "b" }) {
  const choices = race.people.filter((row) => row.id !== person.id && row.id !== other.id);
  if (choices.length === 0) return null;
  return (
    <DropdownMenu label={`Change ${lastName(person.name)} to compare with ${lastName(other.name)}`} trigger={<>Change {lastName(person.name)}</>} triggerVariant="secondary" items={choices.map(row=>({kind:"link",label:row.name,badge:row.role,href:side==="a"?compareHref(race,row.id,other.id):compareHref(race,other.id,row.id)}))}/>
  );
}

export async function Comparison({ race, pair }: { race: RaceView; pair: [PersonView, PersonView] }) {
  const [a, b] = pair;
  const state = stateConfig();
  const issues = stanceIssues();
  const stances = issues.map((issue) => ({ issue, a: stanceFor(a.id, issue.id), b: stanceFor(b.id, issue.id) }));
  const both = stances.filter((row) => row.a && row.b);
  const onlyA = stances.filter((row) => row.a && !row.b);
  const onlyB = stances.filter((row) => !row.a && row.b);
  const neither = stances.filter((row) => !row.a && !row.b).map((row) => row.issue.label);
  const news = await newsForRace(race.raceId, [a.id, b.id]);
  const hasStatements = news.some((item) => item.kind === "stmt" && (item.personIds.includes(a.id) || item.personIds.includes(b.id)));
  const missing = [...neither, ...(hasStatements ? [] : ["Statements"])];
  const votes = { [a.id]: profileFor(a.id).votes.length, [b.id]: profileFor(b.id).votes.length };
  const funded = pair.filter((person) => person.funding?.status === "ok");

  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 cmp [@media(max-width:760px)]:[&_.chead]:sticky [@media(max-width:760px)]:[&_.chead]:mt-[8px] [@media(max-width:760px)]:[&_.cblk]:block [@media(max-width:760px)]:[&_.cblk.on]:block [@media(max-width:760px)]:[&_.cblk.on]:mt-[16px] [@media(max-width:760px)]:[&_.cblk_>_.sec-t]:mt-[12px] [@media(max-width:760px)]:[&_.chead_.cw]:flex-col [@media(max-width:760px)]:[&_.chead_.cw]:items-start [@media(max-width:760px)]:[&_.cblk_>_.sec-t]:hidden [@media(min-width:761px)]:[&_.chead_.crow]:[padding-inline:0] [@media(min-width:761px)]:[&_.chead]:mt-[24px] [@media(max-width:760px)]:[&_.cblk]:mt-[16px] [@media(max-width:760px)]:[&_.cblk_.sec-t]:block [@media(max-width:760px)]:[&_.cv_.ui-btn]:[white-space:normal] [@media(max-width:760px)]:[&_.cv_.ui-btn]:w-full [@media(max-width:760px)]:[&_.cv_.ui-btn]:max-w-[100%] [@media(max-width:760px)]:[&_.cv_.ui-btn]:h-auto [@media(max-width:760px)]:[&_.cv_.ui-btn]:[padding-block:8px] [@media(max-width:760px)]:[&_.cv_.ui-btn]:text-left [@media(max-width:760px)]:max-w-[100%] [@media(max-width:760px)]:[&_.cblk]:max-w-[100%] [@media(max-width:760px)]:[&_.crow]:max-w-[100%] [@media(max-width:760px)]:[&_.cv]:min-w-0 [@media(max-width:760px)]:[&_.cv]:[overflow-wrap:anywhere] [@media(max-width:760px)]:[&_.cv_.url]:[white-space:normal] [@media(max-width:760px)]:[&_.crow]:grid-cols-[minmax(0,_1fr)] [@media(max-width:760px)]:[&_.crow_>_.ck]:[grid-column:auto] [@media(max-width:760px)]:[&_.chead]:[top:calc(61px_+_env(safe-area-inset-top,_0px))] [@media(max-width:760px)]:[&_.chead]:z-[7] [@media(max-width:760px)]:[&_.chead]:[margin:8px_-16px_0] [@media(max-width:760px)]:[&_.chead]:[padding:0_16px] [@media(max-width:760px)]:[&_.chead]:[background:var(--bg)] [@media(max-width:760px)]:[&_.chead]:[border-bottom:1px_solid_var(--line-2)] [@media(max-width:760px)]:[&_.chead_.crow]:grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] [@media(max-width:760px)]:[&_.chead_.crow]:gap-[8px] [@media(max-width:760px)]:[&_.chead_.crow]:[padding:6px_0] [@media(max-width:760px)]:[&_.chead_.cw]:gap-[4px] [@media(max-width:760px)]:[&_.chead_.cw_>_a]:flex [@media(max-width:760px)]:[&_.chead_.cw_>_a]:items-center [@media(max-width:760px)]:[&_.chead_.cw_>_a]:gap-[8px] [@media(max-width:760px)]:[&_.chead_.cw-r]:hidden [@media(max-width:760px)]:[&_.chead_.cw-r]:text-[14px] [@media(max-width:760px)]:[&_.chead_.ui-btn--sm]:min-h-[44px] [@media(max-width:760px)]:[&_.chead_.ui-btn--sm]:[padding-block:0] [@media(max-width:760px)]:[&_.cblk]:[padding-inline:14px] [@media(max-width:760px)]:[&_.crow]:[padding:14px_0] [@media(max-width:760px)]:[&_.crow]:gap-[8px] [@media(max-width:760px)]:[&_.cv]:p-[12px] [@media(max-width:760px)]:[&_.cv]:leading-[1.55] [@media(max-width:760px)]:[&_.cv_.cn]:block [@media(max-width:760px)]:[&_.crow_>_.ck]:mt-0 [@media(max-width:760px)]:[&_.crow_>_.ck]:text-[16px] [@media(max-width:760px)]:[&_p.pt]:text-[16px] [@media(max-width:760px)]:[&_p.pt]:leading-[1.5] [@media(max-width:760px)]:[&_.conly]:[padding:10px_0] [@media(min-width:761px)]:[&_.crow]:[padding-block:26px] [@media(min-width:761px)]:[&_p.pt]:text-[18px] [@media(min-width:761px)]:[&_p.pt]:leading-[1.55] [@media(min-width:761px)]:[&_.pm]:mt-[10px]! [@media(max-width:760px)]:[&_.pm]:[gap:2px_8px] [&_.cblk_>_.sec-t]:[margin:0_0_4px] [&_.cv_.pt_+_.pt]:mt-[8px] [@media(max-width:760px)]:[&_.cv_.cn]:text-[16px] [@media(max-width:760px)]:[&_.cv_.cn]:font-bold [@media(max-width:760px)]:[&_.cv_.cn]:text-(--ink) [@media(max-width:760px)]:[&_.cv_.cn]:mb-[4px] [@media(max-width:760px)]:[&_.chead_.crow_>_.ck]:hidden [@media(max-width:760px)]:[&_.chead_.cw_>_a]:[flex-direction:row] [@media(max-width:760px)]:[&_.chead_.face.lg]:w-[36px] [@media(max-width:760px)]:[&_.chead_.face.lg]:h-[36px] [@media(max-width:760px)]:[&_.chead_.cw_b]:text-[16px] [@media(max-width:760px)]:[&_.chead_.cw_b]:leading-[1.2] [&_.crow_a:not([class])]:inline-block [&_.crow_a:not([class])]:[padding-block:13px] [&_.crow_a:not([class])]:[margin-block:-13px]">
      <Crumbs items={[{ href: "/", label: "Home" }, MY_RACES_CRUMB, { href: `/races/${race.raceId}`, label: race.title }, { label: "Compare" }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">
        Compare {lastName(a.name)} and {lastName(b.name)}
      </h1>
      {race.people.length > 2 ? (
        <div className="cswap flex flex-wrap gap-[8px] [margin:8px_0_0] [&_.ui-btn--sm]:min-h-[44px]">
          <Swap race={race} person={a} other={b} side="a" />
          <Swap race={race} person={b} other={a} side="b" />
        </div>
      ) : null}

      <div className="chead sticky top-[72px] z-[5] [background:var(--bg)] [border-bottom:2px_solid_var(--line-2)] mt-[32px] [&_.crow]:[border-bottom:0] [&_.crow]:items-center [&_.crow]:[padding:12px_0] [@media(max-width:760px)]:top-[60px] [@media(max-width:760px)]:[&_.crow]:grid-cols-[1fr_1fr] [@media(max-width:760px)]:[&_.crow]:gap-[12px] [@media(max-width:760px)]:[&_.ck]:hidden [@media(max-width:760px)]:[padding-block:6px] [@media(max-width:760px)]:[&_.crow]:m-0 [@media(max-width:760px)]:[margin-block:4px] [&_.crow_>_.ck]:flex [&_.crow_>_.ck]:items-center">
        <div className={crowClasses}>
          <div className="ck font-bold text-(--ink-2) text-[16px] [@media(max-width:760px)]:text-[16px] [@media(max-width:760px)]:text-(--ink)" aria-hidden="true" />
          {pair.map((person) => (
            <div className="cw flex items-center justify-between gap-[8px] [&_>_a]:flex [&_>_a]:gap-[12px] [&_>_a]:items-center [&_>_a]:no-underline [&_>_a]:text-(--ink) [&_>_a]:min-w-0 [&_>_a_>_span:not(.face)]:flex [&_>_a_>_span:not(.face)]:flex-col [&_>_a_>_span:not(.face)]:gap-[4px] [&_b]:text-[18px] [@media(max-width:760px)]:[flex-direction:row] [@media(max-width:760px)]:items-center [@media(max-width:760px)]:[&_>_a]:[flex-direction:row] [@media(max-width:760px)]:[&_>_a]:items-center [@media(max-width:760px)]:[&_>_a]:gap-[8px] [@media(max-width:760px)]:[&_b]:text-[16px] [@media(max-width:760px)]:flex-wrap [@media(max-width:760px)]:gap-[6px] [@media(max-width:760px)]:[&_.face.lg]:w-[36px] [@media(max-width:760px)]:[&_.face.lg]:h-[36px] [@media(max-width:760px)]:[&_.ui-btn]:min-h-[44px] [@media(max-width:760px)]:[&_.ui-btn]:[padding:0_8px] [@media(max-width:760px)]:[&_.ui-btn]:text-[14px] [&_>_a]:min-h-[44px]" key={person.id}>
              <Link href={`/candidates/${person.id}`}>
                <Face person={person} size="lg" eager />
                <span>
                  <b>{person.name}</b>
                  <span className="cw-r [@media(max-width:760px)]:hidden text-[16px] text-(--ink-2) flex gap-[6px] items-center flex-wrap">
                    <PartyTag party={person.party} size="sm" /> {person.role}
                    {isWinner(race.raceId, person.name) ? <WonTag /> : null}
                  </span>
                </span>
              </Link>
            </div>
          ))}
        </div>
      </div>

      <Block id="c-overview" title="Background">
        <Row
          label="Filed to run"
          pair={pair}
          cell={(person) =>
            person.filing ? (
              <>
                {person.filing.label} ·{" "}
                <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={person.filing.url} icon label={`filing for ${person.name}`}>
                  {state.filings.name}
                </ExtLink>
              </>
            ) : (
              <span className="none text-(--ink-2) italic">Not in our records</span>
            )
          }
        />
        <Row label="Experience" pair={pair} cell={(person) => <Background person={person} />} />
      </Block>

      {both.length + onlyA.length + onlyB.length > 0 ? (
        <Block id="c-issues" title="Issues">
          {both.map((row) => (
            <Row key={row.issue.id} label={row.issue.label} pair={pair} cell={(person) => <StanceCell stance={(person.id === a.id ? row.a : row.b)!} />} />
          ))}
          {(
            [
              [a, onlyA, "a"],
              [b, onlyB, "b"],
            ] as const
          ).map(([person, rows, side]) =>
            rows.length > 0 ? (
              <div className="conly [padding:14px_0] [border-bottom:1px_solid_var(--line)]" key={person.id}>
                <p className="[margin:0_0_6px] font-bold text-(--ink-2) text-[16px]">Only {lastName(person.name)} has spoken on:</p>
                <div className="flex flex-wrap [gap:4px_8px] items-start">
                  {rows.map((row) => (
                    <details className="ct [background:var(--band)] [border:1px_solid_var(--line)] rounded-[12px] [&[open]]:[flex-basis:100%] [&_>_summary]:cursor-pointer [&_>_summary]:min-h-[44px] [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:gap-[8px] [&_>_summary]:[padding:0_14px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&_>_summary]:[list-style:none]" key={row.issue.id}>
                      <summary>{row.issue.label}</summary>
                      <div className="ctb [padding:0_14px_12px] [&_p]:[margin:4px_0_0]">
                        <StanceCell stance={(side === "a" ? row.a : row.b)!} />
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            ) : null,
          )}
        </Block>
      ) : null}

      <Block id="c-record" title="Voting record">
        <Row
          label="Record"
          pair={pair}
          cell={(person) =>
            votes[person.id] > 0 ? (
              <>
                {votes[person.id]} House votes. <Link href={`/candidates/${person.id}#record`}>See them</Link>
              </>
            ) : (
              <span className="muted text-(--ink-2)">{recordNote(person)}</span>
            )
          }
        />
      </Block>

      <Block id="c-finance" title="Campaign money">
        {funded.length === 0 ? (
          <Row label="Raised" pair={pair} cell={() => <span className="none text-(--ink-2) italic">No totals reported to the Federal Election Commission</span>} />
        ) : (
          <>
            <Row
              label="Raised"
              pair={pair}
              cell={(person) => (person.funding?.status === "ok" ? <span className="num tabular-nums">{money(person.funding.receipts)}</span> : <span className="none text-(--ink-2) italic">No totals reported</span>)}
            />
            <Row label="Spent" pair={pair} cell={(person) => (person.funding?.status === "ok" ? <span className="num tabular-nums">{money(person.funding.disbursements)}</span> : null)} />
            <Row label="Cash on hand" pair={pair} cell={(person) => (person.funding?.status === "ok" ? <span className="num tabular-nums">{money(person.funding.cash)}</span> : null)} />
            <Row
              label="Where it came from"
              pair={pair}
              cell={(person) =>
                person.funding?.status === "ok" && (person.funding.receipts ?? 0) > 0 ? (
                  <>
                    <FundingKey row={person.funding} compact />
                    <FundingBar name={person.name} row={person.funding} compact />
                  </>
                ) : null
              }
            />
            <Row
              label="Sources"
              pair={pair}
              cell={(person) =>
                person.funding ? (
                  <details className="srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none]">
                    <summary>Sources</summary>
                    <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
                      <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={person.funding.sourceUrl} icon>
                        {person.funding.status === "ok" ? fundingCoverage(person.funding) : "FEC committee page"}
                      </ExtLink>
                    </p>
                  </details>
                ) : null
              }
            />
          </>
        )}
        <Row
          label="Outside groups"
          pair={pair}
          cell={(person) => {
            const outside = outsideFor(person);
            if (!outside) return <span className="none text-(--ink-2) italic">None reported</span>;
            return (
              <>
                <p className="outl [margin:4px_0_0] [&_.num]:font-bold">
                  Outside groups for {person.name}: <b className="num tabular-nums">{formatMoney(Math.round(outside.support)).replace(/\.00$/, "")}</b>
                </p>
                <p className="outl [margin:4px_0_0] [&_.num]:font-bold">
                  Outside groups against {person.name}: <b className="num tabular-nums">{formatMoney(Math.round(outside.oppose)).replace(/\.00$/, "")}</b>
                </p>
                <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
                  <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={outside.sourceUrl} icon>
                    FEC independent expenditures
                  </ExtLink>
                </p>
              </>
            );
          }}
        />
      </Block>

      <div className="mt-[24px]">
        <details className="how mt-[24px] text-[16px] [&_summary]:cursor-pointer [&_summary]:text-(--link) [&_summary]:min-h-[44px] [&_summary]:inline-flex [&_summary]:items-center [&_summary]:font-semibold">
          <summary>Sources and method</summary>
          <div className="how-b [details:not([open])_>_&]:hidden text-(--ink-2) max-w-[60ch] pb-[8px]">Blank means we found none.{missing.length > 0 ? ` Nothing found for either candidate: ${missing.join(", ")}.` : ""}</div>
        </details>
      </div>
      <p className="page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
        {funded.map((person) => (
          <Button key={person.id} variant="primary" href={`/finance/candidates/${person.id}`}>
            <Icon name="money" size="sm" />
            See who funds {lastName(person.name)}
          </Button>
        ))}
        <ReportButton />
      </p>
    </div>
  );
}

const partyClasses = [
  "pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text)",
  "[&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text)",
  "[&.kp]:text-(--text)",
].join(" ");

const crowClasses = [
  "crow grid grid-cols-[200px_1fr_1fr] gap-[32px] [padding:16px_0] [border-bottom:1px_solid_var(--line)]",
  "[@media(max-width:760px)]:grid-cols-[1fr_1fr] [@media(max-width:760px)]:gap-[8px]",
  "[@media(max-width:760px)]:[&_>_.ck]:[grid-column:1_/_-1] [@media(max-width:760px)]:[&_>_.ck]:text-[16px]",
  "[@media(max-width:760px)]:[&_>_.ck]:font-bold [@media(max-width:760px)]:[&_>_.ck]:mt-[6px]",
].join(" ");
