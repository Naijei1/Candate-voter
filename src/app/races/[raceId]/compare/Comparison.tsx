import { TextLink } from "@/components/ui/TextLink";
import { SourceFooter } from "@/components/page/SourceFooter";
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
            <span className="vtag inline-block text-[14px] font-bold [padding:2px_8px] rounded-card [background:var(--band)] [border-left:4px_solid_var(--navy)] mb-[4px] [border:1px_solid_var(--line)]">House vote</span>{" "}
          </>
        ) : null}
        {stance.text}
      </p>
      <p className="pm mt-[6px]! flex flex-wrap [gap:4px_8px] items-center text-[14px] text-(--ink-2)">
        <time dateTime={stance.sourceDate}>{dayLabel(stance.sourceDate)}</time>{" "}
        <ExtLink className="schip inline-flex items-center [border:1px_solid_var(--line-2)] rounded-ui text-[14px] font-semibold no-underline [background:var(--bg)] max-w-[100%] min-w-0 [white-space:normal] [overflow:visible] h-auto min-h-[32px] [padding:4px_10px] text-left leading-[1.3]" href={stance.sourceUrl} icon>
          <span className="lb">{stance.sourceName}</span>
        </ExtLink>
      </p>
      {vote ? <span className="hint block mt-[6px] text-[16px] text-(--ink-2)">Vote: {vote}</span> : null}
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
      <div className="ck font-bold text-(--ink-2) text-[16px]">{label}</div>
      {pair.map((person) => (
        <div className="cv text-[16px] rounded-card" key={person.id}>
          <span className="cn hidden">{lastName(person.name)}</span>
          {cell(person)}
        </div>
      ))}
    </div>
  );
}

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="cblk mt-[48px]" id={id} aria-labelledby={`${id}-h`}>
      <h2 className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm" id={`${id}-h`}>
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
    <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] cmp">
      <Crumbs items={[{ href: "/", label: "Home" }, MY_RACES_CRUMB, { href: `/races/${race.raceId}`, label: race.title }, { label: "Compare" }]} />
      <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt font-semibold">
        Compare {lastName(a.name)} and {lastName(b.name)}
      </h1>
      {race.people.length > 2 ? (
        <div className="cswap flex flex-wrap gap-3 [margin:8px_0_0]">
          <Swap race={race} person={a} other={b} side="a" />
          <Swap race={race} person={b} other={a} side="b" />
        </div>
      ) : null}

      <div className="chead sticky top-[72px] z-[5] [background:var(--bg)] [border-bottom:2px_solid_var(--line-2)] mt-[32px]">
        <div className={crowClasses}>
          <div className="ck font-bold text-(--ink-2) text-[16px]" aria-hidden="true" />
          {pair.map((person) => (
            <div className="cw flex items-center justify-between gap-[8px]" key={person.id}>
              <Link href={`/candidates/${person.id}`}>
                <Face person={person} size="lg" eager />
                <span>
                  <b>{person.name}</b>
                  <span className="cw-r text-[16px] text-(--ink-2) flex gap-[6px] items-center flex-wrap">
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
                <ExtLink className="xl" href={person.filing.url} icon label={`filing for ${person.name}`}>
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
                    <details className="ct [background:var(--band)] [border:1px_solid_var(--line)] rounded-card" key={row.issue.id}>
                      <summary>{row.issue.label}</summary>
                      <div className="ctb [padding:0_14px_12px]">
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
                {votes[person.id]} House votes. <TextLink href={`/candidates/${person.id}#record`}>See them</TextLink>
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
                  <SourceFooter summary="Sources">
                    <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
                      <ExtLink className="xl" href={person.funding.sourceUrl} icon>
                        {person.funding.status === "ok" ? fundingCoverage(person.funding) : "FEC committee page"}
                      </ExtLink>
                    </p>
                  </SourceFooter>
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
                <p className="outl [margin:4px_0_0]">
                  Outside groups for {person.name}: <b className="num tabular-nums">{formatMoney(Math.round(outside.support)).replace(/\.00$/, "")}</b>
                </p>
                <p className="outl [margin:4px_0_0]">
                  Outside groups against {person.name}: <b className="num tabular-nums">{formatMoney(Math.round(outside.oppose)).replace(/\.00$/, "")}</b>
                </p>
                <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
                  <ExtLink className="xl" href={outside.sourceUrl} icon>
                    FEC independent expenditures
                  </ExtLink>
                </p>
              </>
            );
          }}
        />
      </Block>

      <div className="mt-[24px]">
        <details className="how mt-[24px] text-[16px]">
          <summary>Sources and method</summary>
          <div className="how-b text-(--ink-2) max-w-[60ch] pb-[8px]">Blank means we found none.{missing.length > 0 ? ` Nothing found for either candidate: ${missing.join(", ")}.` : ""}</div>
        </details>
      </div>
      <p className="page-f flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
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

const partyClasses = "pt font-semibold";

const crowClasses = "crow grid grid-cols-[200px_1fr_1fr] gap-[32px] [padding:16px_0] [border-bottom:1px_solid_var(--line)]";
