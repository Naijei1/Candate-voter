import { Button } from "@/components/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FollowButton } from "@/components/tv/client/Follow";
import { RaceAsk } from "@/components/tv/client/RaceAsk";
import { RaceReport } from "@/components/tv/client/RaceReport";
import { ReportButton } from "@/components/tv/client/Report";
import { Tabs } from "@/components/tv/client/Tabs";
import { Crumbs, Empty, Face, NextNote } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { NewsList } from "@/components/tv/NewsList";
import { MoneyList } from "@/components/tv/MoneyList";
import { RaceCards } from "@/components/tv/RaceCard";
import { ElectionNote } from "@/components/tv/Status";
import { VoteRecord } from "@/components/tv/Votes";
import { shortMoney } from "@/lib/finance/model";
import { dayLabel } from "@/lib/format";
import { KY_BALLOT_SOURCES } from "@/lib/site/ky-ballot";
import { profileFor, type SocialAccount } from "@/lib/site/profiles";
import { stanceIssues } from "@/lib/site/stances";
import { FederalRaceRow } from "@/components/tv/Federal";
import { CONGRESS_SOURCE, memberForRace } from "@/lib/congress/officeholders";
import { stateConfig, statePath, type FederalStateConfig } from "@/lib/states";
import { federalRaceFor, federalRaceTitle } from "@/lib/tv/federal";
import { raceQuestions } from "@/lib/tv/ask";
import { newsForRace } from "@/lib/tv/news";
import { initials, lastName } from "@/lib/tv/party";
import { splitSentence } from "@/lib/tv/short-line";
import { defaultPair, isHouseVote, stanceFor, voteChoice, type PersonView, type RaceView } from "@/lib/tv/people";
import { raceTimeline, recordNote } from "@/lib/tv/race-extra";
import { isWinner, winnerName } from "@/lib/tv/results-gate";

const OLD_TABS = { overview: "record", issues: "record", finance: "money", statements: "news", polls: "record" };

function Stat({ term, value }: { term: string; value: number | null | undefined }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd className="num tabular-nums">{value == null ? "No FEC report" : shortMoney(value)}</dd>
    </div>
  );
}

function Side({ person, race }: { person: PersonView; race: RaceView }) {
  const src = person.photo?.src ?? person.photo?.small ?? null;
  const endorsements = profileFor(person.id).endorsements.length;
  const funding = person.funding?.status === "ok" ? person.funding : null;
  return (
    <div className={`h2h-s [&_.pt]:text-[16px] [&_>_.pt]:justify-center flex flex-col items-center text-center gap-[8px] min-w-0 ${person.party.key}`}>
      <Link className="h2h-who [&:hover_.h2h-n]:underline flex flex-col items-center gap-[12px] text-(--text) no-underline rounded-[12px]" href={`/candidates/${person.id}`}>
        <span className={`h2h-ph [&_img]:w-full [&_img]:h-full [&_img]:object-cover [&_img]:[object-position:50%_20%] [&_.ini]:[font:700_48px/1.15_var(--serif)] [&_.ini]:text-(--text) [@media(max-width:760px)]:w-[96px] [@media(max-width:760px)]:h-[96px] grid [place-items:center] w-[148px] h-[148px] rounded-[50%] overflow-hidden [background:var(--surface-raised)] [box-shadow:0_0_0_5px_var(--border-strong)] ${person.party.key}`}>{src ? <img src={src} alt="" loading="eager" width={168} height={168} /> : <span className="ini">{initials(person.name)}</span>}</span>
        <span className="h2h-n [font:700_clamp(22px,_2.4vw,_28px)/1.15_var(--serif)]">{person.name}</span>
      </Link>
      <p className={`pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text) ${person.party.key}`}>{person.party.tag}</p>
      {isWinner(race.raceId, person.name) ? (
        <p className="[margin:6px_0_0] text-center max-w-[none]">
          <span className="won-h text-(--text) [@media(min-width:761px)]:text-[16px] inline-flex items-center ml-[8px] [padding:2px_8px] rounded-[6px] [font:700_14px/1.2_var(--sans)] tracking-[.04em] [vertical-align:1px] [background:transparent] [border:1px_solid_var(--text-muted)] [font:700_18px/1.2_var(--serif)] text-(--navy-800)">Won</span>
        </p>
      ) : null}
      <dl className="h2h-st [&_>_div]:flex [&_>_div]:flex-col [&_>_div]:items-center [&_>_div]:min-w-[96px] [&_>_div]:[padding:8px_12px] [&_>_div]:rounded-[12px] [&_>_div]:[background:var(--surface-2)] [&_>_div]:[border:1px_solid_var(--border)] [&_dt]:[font:700_14px/1.2_var(--sans)] [&_dt]:tracking-normal [&_dt]:text-(--text-muted) [&_dd]:[margin:4px_0_0] [&_dd]:[font:700_16px/1.2_var(--sans)] [&_dd]:text-(--text) [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:items-stretch [@media(max-width:760px)]:w-full [@media(max-width:760px)]:[&_>_div]:min-w-0 [@media(max-width:760px)]:[&_>_div]:[padding:6px_8px] [@media(max-width:760px)]:[&_dd]:text-[16px] flex flex-wrap justify-center gap-[8px] mt-[4px]">
        <Stat term="Raised" value={funding?.receipts} />
        <Stat term="Spent" value={funding?.disbursements} />
        <Stat term="Cash on hand" value={funding?.cash} />
        {endorsements > 0 ? (
          <div>
            <dt>Endorsements</dt>
            <dd className="num tabular-nums">{endorsements}</dd>
          </div>
        ) : null}
      </dl>
      {person.oneLine ? <p className="h2h-f [@media(max-width:760px)]:text-[14px] max-w-[40ch] text-[16px] text-(--text-muted)">{person.oneLine}</p> : null}
    </div>
  );
}

function IssueRows({ pair }: { pair: [PersonView, PersonView] }) {
  const [a, b] = pair;
  const cell = (person: PersonView, issueId: string) => {
    const stance = stanceFor(person.id, issueId);
    if (!stance) return <p className="is-s [&.none]:text-(--text-subtle) [&.none]:italic text-[16px] leading-[1.5] text-(--text) none text-(--ink-2) italic">No statement from {lastName(person.name)} in our records.</p>;
    const vote = isHouseVote(stance) ? voteChoice(stance.text) : null;
    return (
      <>
        <p className="is-s [&.none]:text-(--text-subtle) [&.none]:italic text-[16px] leading-[1.5] text-(--text)">
          <span className="is-w [@media(max-width:760px)]:[display:inline] hidden font-bold text-(--text)">{lastName(person.name)}: </span>
          {isHouseVote(stance) ? (
            <>
              <span className="vtag inline-block text-[14px] font-bold [padding:2px_8px] rounded-[12px] [background:var(--band)] [border-left:4px_solid_var(--navy)] mb-[4px] [border:1px_solid_var(--line)]">House vote</span>{" "}
            </>
          ) : null}
          {splitSentence(stance.text)[0]}
        </p>
        <p className="is-m [&_a]:text-(--link) mt-[6px] text-[14px] text-(--text-muted)">
          <time dateTime={stance.sourceDate}>{dayLabel(stance.sourceDate)}</time>{" "}
          <ExtLink className="srcx text-[14px] text-(--ink-2) [overflow-wrap:anywhere] [@media(max-width:760px)]:text-[16px]" href={stance.sourceUrl} title={stance.sourceName}>
            {stance.sourceName.split(",")[0]}
          </ExtLink>
          {vote ? <span className="hint block mt-[6px] text-[16px] text-(--ink-2) [&_a]:text-(--ink-2)"> · Vote: {vote}</span> : null}
        </p>
      </>
    );
  };
  return (
    <div className="is mt-[16px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] [padding:4px_24px] [box-shadow:var(--shadow)] [&_.vtag]:[background:var(--surface-2)] [&_.vtag]:[border-left-color:var(--accent)] [&_.vtag]:text-(--text) [@media(max-width:760px)]:[padding:4px_16px] [&_.vtag]:[border-color:var(--accent)] [&_ul]:w-full">
      <div className="is-hd [&_span:nth-child(2)]:text-center [&_span:last-child]:text-right [@media(max-width:760px)]:hidden grid grid-cols-[minmax(0,_1fr)_170px_minmax(0,_1fr)] gap-[20px] [padding:14px_0] [border-bottom:1px_solid_var(--border)] [font:700_14px/1.2_var(--sans)] tracking-[0] text-(--text-subtle)" aria-hidden="true">
        <span>{a.name}</span>
        <span>Issue</span>
        <span>{b.name}</span>
      </div>
      <ul role="list">
        {stanceIssues().map((issue) => (
          <li key={issue.id} className="is-r [&:first-child]:[border-top:0] [@media(max-width:760px)]:grid-cols-[1fr] [@media(max-width:760px)]:gap-[10px] w-full max-w-[none] grid grid-cols-[minmax(0,_1fr)_170px_minmax(0,_1fr)] gap-[20px] [padding:18px_0] [border-top:1px_solid_var(--border)] [align-items:start]">
            <h3 className="is-i [@media(max-width:760px)]:[order:0] [@media(max-width:760px)]:text-left [order:2] [align-self:center] text-center [font:700_16px/1.3_var(--sans)] text-(--text)">{issue.label}</h3>
            <div className="is-a [@media(max-width:760px)]:[order:1] [order:1]">{cell(a, issue.id)}</div>
            <div className="is-b [@media(max-width:760px)]:[order:2] [@media(max-width:760px)]:text-left [order:3] [text-align:right]">{cell(b, issue.id)}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function uniqueSocial(rows: SocialAccount[]): SocialAccount[] {
  return [...new Map(rows.map((row) => [row.url.replace(/\/+$/, "").toLowerCase(), row])).values()];
}

function Contact({ people }: { people: PersonView[] }) {
  return (
    <>
      <ul className="ct-g [gap:0_40px] grid gap-[16px]" role="list">
        {people.map((person) => {
          const profile = profileFor(person.id);
          const social = uniqueSocial(profile.social);
          return (
            <li key={person.id} className="ct-c [&_h3]:flex [&_h3]:items-center [&_h3]:gap-[10px] [&_h3]:[font:700_16px/1.3_var(--sans)] [&_h3]:text-(--text) [&_h3]:mb-[10px] [&_h3_>_span:last-child]:flex [&_h3_>_span:last-child]:flex-col [&_h3_.pt]:text-[14px] [&_.chips]:[gap:0_16px] [&_.chip]:min-h-[44px] [&_.chip]:p-0 [&_.chip]:text-[16px] [&_.chip]:[border:0] [&_.chip]:rounded-none [&_.chip]:[background:none] [&_.chip]:text-(--link) [&_.chip]:font-normal [&_.chip]:underline [&_.chip]:[text-underline-offset:3px] [&_.chip:hover]:text-(--text) [&_.chip:hover]:[background:none] [border:0] [border-top:1px_solid_var(--border)] rounded-none [background:none] [box-shadow:none] [padding:16px_0]">
              <h3>
                <Face person={person} />
                <span>
                  {person.name}
                  <span className={`pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text) ${person.party.key}`}>{person.party.tag}</span>
                </span>
              </h3>
              {person.website || social.length ? (
                <div className="chips flex flex-wrap gap-[8px] [&.col]:flex-col [&.col]:items-stretch [@media(max-width:600px)]:[&_.chip]:pt-[8px] [@media(max-width:600px)]:[&_.chip]:pb-[8px] [&.col_.chip]:rounded-[12px] [&.col_.chip]:[padding:10px_14px] [&.col_.chip]:min-h-[44px] [&[role='group']]:flex [&[role='group']]:flex-wrap [&[role='group']]:[gap:0_24px] [&[role='group']]:[border-bottom:1px_solid_var(--border)] [&[role='group']]:mb-[16px] [&_>_a.chip]:min-h-[44px] [&_>_a.chip]:p-0 [&_>_a.chip]:[border:0] [&_>_a.chip]:rounded-none [&_>_a.chip]:[background:none] [&_>_a.chip]:text-(--link) [&_>_a.chip]:font-normal [&_>_a.chip]:underline [&_>_a.chip]:[text-underline-offset:3px] [&_>_a.chip:hover]:text-(--text) [&_>_a.chip:hover]:[background:none]">
                  {person.website ? (
                    <ExtLink className="ui-chip" href={person.website.url}>
                      <Icon name="link" size="sm" />
                      Website
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ) : null}
                  {social.map((row) => (
                    <ExtLink key={row.url} className="ui-chip" href={row.url} label={row.kind === "office" ? "official office" : "campaign"}>
                      {row.platform}
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ))}
                </div>
              ) : (
                <p className="muted text-(--ink-2)">No website or social accounts in our records.</p>
              )}
            </li>
          );
        })}
      </ul>
      <NextNote className="mt-[16px] text-[16px] text-(--text-muted)">Their latest posts from X, Facebook and Instagram, shown with each platform’s own embed.</NextNote>
    </>
  );
}

function Record({ race }: { race: RaceView }) {
  return (
    <>
      {race.people.map((person) => {
        const votes = profileFor(person.id).votes;
        return (
          <div className="recblk [padding:20px_0] [border-bottom:1px_solid_var(--line)] [&_h3]:flex [&_h3]:gap-[12px] [&_h3]:items-center [&_h3]:[font:700_18px/1.3_var(--sans)] [&_h3]:mb-[12px] [&_>_a]:inline-flex [&_>_a]:min-h-[44px] [&_>_a]:items-center" key={person.id}>
            <h3>
              <Face person={person} />
              {person.name}
            </h3>
            {votes.length > 0 ? (
              <>
                <VoteRecord votes={votes} first={4} more={false} />
                {votes.length > 4 ? <Link href={`/candidates/${person.id}#record`}>All {votes.length} votes</Link> : null}
              </>
            ) : (
              <p className="muted text-(--ink-2)">{recordNote(person)}</p>
            )}
          </div>
        );
      })}
      <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
        Source:{" "}
        <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href="https://clerk.house.gov/Votes" icon>
          House Clerk roll-call votes
        </ExtLink>
      </p>
    </>
  );
}

function Finance({ race }: { race: RaceView }) {
  return (
    <>
      <MoneyList race={race} />
      <details className="srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none]">
        <summary>Sources</summary>
        <p className="fnote text-[14px] mt-[10px] text-(--ink-2)">
          <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={KY_BALLOT_SOURCES[2].url} icon>
            FEC candidate totals
          </ExtLink>
        </p>
      </details>
    </>
  );
}

export async function FederalRacePage({ raceId, state }: { raceId: string; state: FederalStateConfig }) {
  const found = await federalRaceFor(state, raceId);
  if (found === null) notFound();
  const title = federalRaceTitle(raceShape(raceId), state.name);
  const holders = memberForRace(raceId);
  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0 page-root [@media(min-width:761px)]:pt-[32px] [@media(max-width:600px)]:[&_.sec-head]:flex-wrap [@media(max-width:600px)]:[&_.sec-head]:items-start [@media(max-width:760px)]:[&:has(.nf)_>_.lede]:mt-[8px]">
      <Crumbs items={[{ href: "/", label: "Home" }, { href: statePath(state), label: state.name }, { label: title }]} />
      <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em] pt [p&]:text-[16px] [p&]:leading-[1.45] [&:has(~_.pmore[open])]:hidden font-semibold [&.rep]:text-(--text) [&.dem]:text-(--text) [&.ind]:text-(--text) [&.oth]:text-(--text) [&.wi]:text-(--text) [&.lib]:text-(--text) [&.kp]:text-(--text)">{title}</h1>
      <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">
        {holders.length
          ? `Held now by ${holders.map((member) => `${member.name} (${member.party})`).join(" and ")}.`
          : "No current officeholder for this seat in our records."}{" "}
        General election: {dayLabel(state.generalElection)}.
      </p>
      {found === "missing" ? (
        <p className="em-soon max-w-[none] [margin:6px_0_12px] text-(--text-muted) text-[16px]">
          The FEC filing records for this race did not load. Try again shortly.
        </p>
      ) : (
        <ul className="flex flex-col gap-[0] [border-top:1px_solid_var(--border)]" role="list">
          <FederalRaceRow race={found} />
        </ul>
      )}
      <p className="src text-[16px] text-(--ink-2) mt-[16px] [&_a]:text-(--ink-2) [&_.ck]:text-(--ink) [&_.ck]:font-semibold [@media(max-width:760px)]:text-[16px] max-w-[none]">
        Source:{" "}
        <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={found !== "missing" && found.sourceUrl ? found.sourceUrl : "https://www.fec.gov/data/"} icon>
          Federal Election Commission (FEC) Form 2 filings
        </ExtLink>
        ;{" "}
        <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={CONGRESS_SOURCE.href} icon>
          {CONGRESS_SOURCE.name}
        </ExtLink>
      </p>
      <NextNote>The certified ballot, positions and campaign money for this race.</NextNote>
      <p>
        <Button variant="ghost" size="sm" href={statePath(state)}>
          All {state.name} races
        </Button>
      </p>
    </div>
  );
}

export function raceShape(raceId: string): { office: "senate" | "house"; district: string | null } {
  return raceId.includes("-senate-") ? { office: "senate", district: null } : { office: "house", district: raceId.slice(-2) };
}

export async function RaceGuide({ race }: { race: RaceView }) {
  const state = stateConfig();
  const pair = defaultPair(race);
  const compareHref = pair ? `/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}` : null;
  const news = await newsForRace(
    race.raceId,
    race.people.map((person) => person.id),
  );
  const statements = news.filter((item) => item.kind === "stmt");
  const reporting = news.filter((item) => item.kind !== "stmt");
  const timeline = raceTimeline(race);
  const place = race.office === "senate" ? "the Senate race" : race.short;
  const questions = pair ? ["How do these candidates differ?", ...raceQuestions(race)] : raceQuestions(race);
  const others = pair ? race.people.filter((person) => !pair.includes(person)) : race.people;

  const tabs = [
    { id: "record", label: "Voting record", panel: <Record race={race} /> },
    { id: "money", label: "Money", panel: <Finance race={race} /> },
    {
      id: "news",
      label: "News",
      panel: (
        <>
          {statements.length > 0 ? (
            <>
              <h3 className="sub-h [&:first-child]:mt-0 text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">What the candidates said</h3>
              <NewsList items={statements} />
            </>
          ) : null}
          <h3 className="sub-h [&:first-child]:mt-0 text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">Timeline</h3>
          {timeline.length > 0 ? (
            <ol className="tl [border-left:2px_solid_var(--line)] ml-[8px] [&_li]:relative [&_li]:[padding:0_0_24px_24px] [&_time]:text-[16px] [&_time]:font-bold [&_time]:text-(--ink-2) [&_time]:tabular-nums [&_p]:mt-[2px]">
              {timeline.map((item, index) => (
                <li key={`${item.date}-${index}`}>
                  <time dateTime={item.date}>{dayLabel(item.date)}</time>
                  <p>{item.text}</p>
                  <ExtLink className="srcl block text-[16px] text-(--ink-2) mt-[6px] [@media(max-width:760px)]:text-[16px]" href={item.sourceUrl}>
                    {item.sourceName}
                  </ExtLink>
                </li>
              ))}
            </ol>
          ) : (
            <Empty title="No updates yet." />
          )}
          {reporting.length > 0 ? (
            <>
              <h3 className="sub-h [&:first-child]:mt-0 text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">In the news</h3>
              <NewsList items={reporting} />
            </>
          ) : null}
        </>
      ),
    },
  ];

  return (
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <Crumbs
        items={[
          { href: "/", label: "Home" },
          { href: statePath(state), label: "Election Map" },
          { href: `${statePath(state)}${race.office === "house" ? "?view=congressional" : ""}`, label: "Federal" },
          { label: race.office === "senate" ? race.title : `${state.code}-${Number(race.district)} · U.S. House` },
        ]}
      />
      <div className="rp grid grid-cols-[minmax(0,_1fr)_360px] gap-[40px] [align-items:start] mt-[8px] [@media(max-width:1100px)]:grid-cols-[minmax(0,_1fr)]">
        <div className="rp-main [&_>_.ract]:justify-start [&_>_.ract]:mt-[20px] min-w-0">
          <div className="rhead flex justify-between gap-[32px] items-start [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:gap-[20px] [&_+_.cards]:mt-[24px] [@media(max-width:720px)]:[&_+_.cards]:mt-[20px] mt-[8px]">
            <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em]">
              {race.title}
              {race.subtitle ? <span className="t-h1-sub block [font:600_18px/1.4_var(--sans)] text-(--ink-2) mt-[4px] tracking-[0]">{race.subtitle}</span> : null}
            </h1>
          </div>
          <ElectionNote raceId={race.raceId} />

          {pair ? (
            <div className="h2h grid grid-cols-[minmax(0,_1fr)_auto_minmax(0,_1fr)] gap-[24px] [align-items:start] mt-[28px] p-[28px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] [@media(max-width:760px)]:grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] [@media(max-width:760px)]:[gap:16px_12px] [@media(max-width:760px)]:[padding:18px_12px] [@media(max-width:360px)]:grid-cols-[minmax(0,_1fr)]">
              <Side person={pair[0]} race={race} />
              <span className="h2h-vs [@media(max-width:760px)]:hidden [align-self:center] [font:700_28px/1.15_var(--serif)] text-(--text) tracking-[.04em]" aria-hidden="true">
                VS
              </span>
              <Side person={pair[1]} race={race} />
            </div>
          ) : null}
          {pair ? (
            <p className="h2h-src [&_a]:text-(--text-muted) [@media(max-width:760px)]:text-left mt-[10px] text-[14px] text-(--text-muted) [text-align:right]">
              Money: FEC candidate totals.{" "}
              <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={KY_BALLOT_SOURCES[2].url} icon>
                Source
              </ExtLink>
            </p>
          ) : null}

          {others.length > 0 ? (
            <section className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px] rp-all [&_.sub-h]:[margin:0_0_12px] [&_.sub-h]:text-[18px] mt-[24px]" aria-labelledby="h-all">
              <h2 id="h-all" className="sub-h [&:first-child]:mt-0 text-(--text) [font:700_22px/1.2_var(--serif)] [margin:40px_0_8px]">
                {pair ? "Also on the ballot" : "Everyone on the ballot"}
              </h2>
              <RaceCards race={{ ...race, people: others }} />
            </section>
          ) : null}
          <div className="ract flex-none [@media(max-width:760px)]:justify-start flex flex-wrap gap-[8px] items-center mt-[16px] justify-start">
            {pair && compareHref ? (
              <Button variant="secondary" href={compareHref}>
                Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}
                <Icon name="right" size="sm" />
              </Button>
            ) : null}
            <FollowButton type="race" id={race.raceId} name={race.title} label="Follow race" />
          </div>

          {pair ? (
            <section className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]" aria-labelledby="h-issues">
              <h2 id="h-issues" className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">
                Side by side, issue by issue
              </h2>
              <IssueRows pair={pair} />
              {compareHref ? (
                <p className="tabfoot mt-[24px]">
                  <Link href={compareHref}>Read the full statements side by side</Link>
                </p>
              ) : null}
            </section>
          ) : null}

          <div className="rp-two [@media(max-width:1100px)]:grid-cols-[minmax(0,_1fr)] grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] gap-[16px] [margin:32px_0_40px] [align-items:start]">
            {pair ? (
              <section className="rp-box [padding:22px_24px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] min-w-0 [@media(max-width:760px)]:[padding:18px_16px]" aria-labelledby="h-report">
                <h2 id="h-report" className="[font:700_18px/1.2_var(--serif)] text-(--text) mb-[14px]">
                  Report: where they stand
                </h2>
                <RaceReport raceId={race.raceId} compareHref={compareHref} />
              </section>
            ) : null}
            <section className="rp-box [padding:22px_24px] rounded-[12px] [background:var(--surface)] [border:1px_solid_var(--border)] min-w-0 [@media(max-width:760px)]:[padding:18px_16px]" aria-labelledby="h-contact">
              <h2 id="h-contact" className="[font:700_18px/1.2_var(--serif)] text-(--text) mb-[14px]">
                Contact &amp; social
              </h2>
              <Contact people={pair ?? race.people} />
            </section>
          </div>

          <Tabs label="About this race" tabs={tabs} aliases={OLD_TABS} />
          <p className="page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
            <ReportButton />
            <Link href="/sources">Sources</Link>
            <Link href={statePath(state)}>All {state.name} races</Link>
          </p>
          <details className="how mt-[24px] text-[16px] [&_summary]:cursor-pointer [&_summary]:text-(--link) [&_summary]:min-h-[44px] [&_summary]:inline-flex [&_summary]:items-center [&_summary]:font-semibold">
            <summary>Sources and method</summary>
            <div className="how-b [details:not([open])_>_&]:hidden text-(--ink-2) max-w-[60ch] pb-[8px]">
              The two candidates who raised the most are shown side by side.{" "}
              {winnerName(race.raceId) ? "In lists, the winner comes first. The rest follow the printed ballot: " : "Other candidates follow the printed ballot: "}A to Z by last name, then
              write-in candidates.
            </div>
          </details>
        </div>
        <aside className="rp-ask [@media(max-width:1100px)]:static [@media(max-width:1100px)]:max-h-[none] [@media(max-width:1100px)]:[overflow:visible] [position:sticky] [top:calc(var(--hdr-h)_+_16px)] [max-height:calc(100vh_-_var(--hdr-h)_-_32px)] [overflow-y:auto] rounded-[12px]" aria-label="Ask about this race">
          <RaceAsk raceId={race.raceId} place={place} questions={questions} state={state.code} />
        </aside>
      </div>
    </div>
  );
}
