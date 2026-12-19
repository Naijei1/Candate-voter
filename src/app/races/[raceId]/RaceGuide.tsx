import { TextLink, NavigationLink as Link } from "@/components/ui/TextLink";
import { SourceFooter } from "@/components/page/SourceFooter";
import { PageShell } from "@/components/page/PageShell";
import { Section } from "@/components/page/Section";
import { Button } from "@/components/ui";
import { notFound } from "next/navigation";
import { FollowButton } from "@/components/tv/client/Follow";
import { AskChat } from "@/components/chat/AskChat";
import { RaceReport, ReportButton } from "@/components/tv/client/Report";
import { Tabs } from "@/components/tv/client/Guide";
import { Crumbs, Empty, Face, NextNote } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { NewsList } from "@/components/tv/Congress";
import { MoneyList } from "@/components/tv/MoneyView";
import { RaceCards, ElectionNote, VoteRecord, FederalRaceRow } from "@/components/tv/RaceCard";
import { shortMoney } from "@/lib/finance/model";
import { dayLabel } from "@/lib/format";
import { KY_BALLOT_SOURCES } from "@/lib/site/ky-ballot";
import { profileFor, type SocialAccount } from "@/lib/site/profiles";
import { stanceIssues } from "@/lib/site/stances";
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

function Stat({ term, value }: { term: string; value: number | null | undefined }) { return (<div><dt>{term}</dt><dd className="num tabular-nums">{value == null ? "No FEC report" : shortMoney(value)}</dd></div>); }

function Side({ person, race }: { person: PersonView; race: RaceView }) {
  const src = person.photo?.src ?? person.photo?.small ?? null;
  const endorsements = profileFor(person.id).endorsements.length;
  const funding = person.funding?.status === "ok" ? person.funding : null;
  return (<div className={`h2h-s flex flex-col items-center text-center gap-[8px] min-w-0 ${person.party.key}`}>
      <Link className="h2h-who flex flex-col items-center gap-3 text-(--text) no-underline rounded-card" href={`/candidates/${person.id}`}>
        <span className={`h2h-ph grid [place-items:center] w-[148px] h-[148px] rounded-[50%] overflow-hidden [background:var(--surface-raised)] [box-shadow:0_0_0_5px_var(--border-strong)] ${person.party.key}`}>{src ? <img src={src} alt="" loading="eager" width={168} height={168} /> : <span className="ini">{initials(person.name)}</span>}</span>
        <span className="h2h-n [font:700_clamp(22px,_2.4vw,_28px)/1.15_var(--serif)]">{person.name}</span>
      </Link>
      <p className={`pt font-semibold ${person.party.key}`}>{person.party.tag}</p>
      {isWinner(race.raceId, person.name) ? (<p className="[margin:6px_0_0] text-center max-w-[none]">
          <span className="won-h inline-flex items-center ml-2 px-2 py-0.5 font-semibold text-(--text) [border:1px_solid_var(--text-muted)]">Won</span>
        </p>) : null}
      <dl className="h2h-st [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:[align-items:stretch] [@media(max-width:760px)]:w-full [&_dd]:[margin:4px_0_0] [&_dd]:[font:700_16px/1.2_var(--sans)] [&_dd]:[color:var(--text)] flex flex-wrap justify-center gap-[8px] mt-[4px]">
        <Stat term="Raised" value={funding?.receipts} />
        <Stat term="Spent" value={funding?.disbursements} />
        <Stat term="Cash on hand" value={funding?.cash} />
        {endorsements > 0 ? (<div><dt>Endorsements</dt><dd className="num tabular-nums">{endorsements}</dd></div>) : null}
      </dl>
      {person.oneLine ? <p className="h2h-f [@media(max-width:760px)]:[font-size:14px] max-w-[40ch] text-[16px] text-(--text-muted)">{person.oneLine}</p> : null}</div>);
}

function IssueRows({ pair }: { pair: [PersonView, PersonView] }) {
  const [a, b] = pair;
  const cell = (person: PersonView, issueId: string) => {
    const stance = stanceFor(person.id, issueId);
    if (!stance) return <p className="is-s text-[16px] leading-[1.5] text-(--text) none">No statement from {lastName(person.name)} in our records.</p>;
    const vote = isHouseVote(stance) ? voteChoice(stance.text) : null;
    return (<>
        <p className="is-s text-[16px] leading-[1.5] text-(--text)">
          <span className="is-w [@media(max-width:760px)]:[display:inline] hidden font-bold text-(--text)">{lastName(person.name)}: </span>
          {isHouseVote(stance) ? (<><span className="vtag inline-block text-[14px] font-bold [padding:2px_8px] rounded-card [background:var(--band)] [border-left:4px_solid_var(--navy)] mb-[4px] [border:1px_solid_var(--line)]">House vote</span>{" "}</>) : null}
          {splitSentence(stance.text)[0]}
        </p>
        <p className="is-m [&_a]:[color:var(--link)] mt-[6px] text-[14px] text-(--text-muted)">
          <time dateTime={stance.sourceDate}>{dayLabel(stance.sourceDate)}</time>{" "}
          <ExtLink className="srcx [@media(max-width:760px)]:[font-size:16px] text-[14px] text-(--ink-2) [overflow-wrap:anywhere]" href={stance.sourceUrl} title={stance.sourceName}>{stance.sourceName.split(",")[0]}</ExtLink>
          {vote ? <span className="hint block mt-[6px] text-[16px] text-(--ink-2)"> · Vote: {vote}</span> : null}</p>
      </>);
  };
  return (<div className="is mt-4 rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] [padding:4px_24px] [box-shadow:var(--shadow)]">
      <div className="is-hd [@media(max-width:760px)]:hidden grid grid-cols-[minmax(0,_1fr)_170px_minmax(0,_1fr)] gap-[20px] [padding:14px_0] [border-bottom:1px_solid_var(--border)] [font:700_14px/1.2_var(--sans)] tracking-[0] text-(--text-subtle)" aria-hidden="true">
        <span>{a.name}</span>
        <span>Issue</span>
        <span>{b.name}</span>
      </div>
      <ul role="list">
        {stanceIssues().map((issue) => (<li key={issue.id} className="is-r [@media(max-width:760px)]:grid-cols-1 [@media(max-width:760px)]:[gap:10px] w-full max-w-[none] grid grid-cols-[minmax(0,_1fr)_170px_minmax(0,_1fr)] gap-[20px] [padding:18px_0] [border-top:1px_solid_var(--border)] [align-items:start]">
            <h3 className="is-i [@media(max-width:760px)]:[order:0] [@media(max-width:760px)]:[text-align:left] [order:2] [align-self:center] text-center [font:700_16px/1.3_var(--sans)] text-(--text)">{issue.label}</h3>
            <div className="is-a [@media(max-width:760px)]:[order:1] [order:1]">{cell(a, issue.id)}</div>
            <div className="is-b [@media(max-width:760px)]:[order:2] [@media(max-width:760px)]:[text-align:left] [order:3] [text-align:right]">{cell(b, issue.id)}</div></li>))}</ul></div>);
}

function uniqueSocial(rows: SocialAccount[]): SocialAccount[] { return [...new Map(rows.map((row) => [row.url.replace(/\/+$/, "").toLowerCase(), row])).values()]; }

function Contact({ people }: { people: PersonView[] }) {
  return (<>
      <ul className="ct-g [gap:0_40px] grid gap-4" role="list">
        {people.map((person) => {
          const profile = profileFor(person.id);
          const social = uniqueSocial(profile.social);
          return (<li key={person.id} className="ct-c [border:0] [border-top:1px_solid_var(--border)] rounded-none [background:none] [box-shadow:none] [padding:16px_0]">
              <h3><Face person={person} /><span>{person.name}<span className={`pt font-semibold ${person.party.key}`}>{person.party.tag}</span></span></h3>
              {person.website || social.length ? (<div className="flex flex-wrap gap-3">
                  {person.website ? (<ExtLink className="ui-btn ui-btn--sm ui-chip" href={person.website.url}><Icon name="link" size="sm" />Website<Icon name="ext" size="xs" /></ExtLink>) : null}
                  {social.map((row) => (<ExtLink key={row.url} className="ui-btn ui-btn--sm ui-chip" href={row.url} label={row.kind === "office" ? "official office" : "campaign"}>{row.platform}<Icon name="ext" size="xs" /></ExtLink>))}
                </div>) : (<p className="muted text-(--ink-2)">No website or social accounts in our records.</p>)}</li>);
        })}
      </ul>
      <NextNote className="mt-4 text-[16px] text-(--text-muted)">Their latest posts from X, Facebook and Instagram, shown with each platform’s own embed.</NextNote>
    </>);
}

function Record({ race }: { race: RaceView }) {
  return (<>
      {race.people.map((person) => {
        const votes = profileFor(person.id).votes;
        return (<div className="recblk [&_>_a]:inline-flex [&_>_a]:[min-height:44px] [&_>_a]:items-center [padding:20px_0] [border-bottom:1px_solid_var(--line)]" key={person.id}>
            <h3><Face person={person} />{person.name}</h3>
            {votes.length > 0 ? (<><VoteRecord votes={votes} first={4} more={false} />{votes.length > 4 ? <TextLink href={`/candidates/${person.id}#record`}>All {votes.length} votes</TextLink> : null}</>) : (<p className="muted text-(--ink-2)">{recordNote(person)}</p>)}</div>);
      })}
      <SourceFooter>Source:{" "}<ExtLink className="xl" href="https://clerk.house.gov/Votes" icon>House Clerk roll-call votes</ExtLink></SourceFooter>
    </>);
}

function Finance({ race }: { race: RaceView }) { return (<><MoneyList race={race} /><SourceFooter summary="Sources"><p className="fnote"><ExtLink className="xl" href={KY_BALLOT_SOURCES[2].url} icon>FEC candidate totals</ExtLink></p></SourceFooter></>); }

export async function FederalRacePage({ raceId, state }: { raceId: string; state: FederalStateConfig }) {
  const found = await federalRaceFor(state, raceId);
  if (found === null) notFound();
  const title = federalRaceTitle(raceShape(raceId), state.name);
  const holders = memberForRace(raceId);
  return (<PageShell title={title} crumbs={[{ href: "/", label: "Home" }, { href: statePath(state), label: state.name }, { label: title }]} lede={<>{holders.length ? `Held now by ${holders.map((member) => `${member.name} (${member.party})`).join(" and ")}.` : "No current officeholder for this seat in our records."}{" "}General election: {dayLabel(state.generalElection)}.</>}>
      {found === "missing" ? (<p className="em-soon">The FEC filing records for this race did not load. Try again shortly.</p>) : (<ul className="flex flex-col gap-[0] [border-top:1px_solid_var(--border)]" role="list"><FederalRaceRow race={found} /></ul>)}
      <SourceFooter>
        Source:{" "}
        <ExtLink className="xl" href={found !== "missing" && found.sourceUrl ? found.sourceUrl : "https://www.fec.gov/data/"} icon>Federal Election Commission (FEC) Form 2 filings</ExtLink>
        ;{" "}
        <ExtLink className="xl" href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink>
      </SourceFooter>
      <NextNote>The certified ballot, positions and campaign money for this race.</NextNote>
      <p><Button variant="ghost" size="sm" href={statePath(state)}>All {state.name} races</Button></p></PageShell>);
}

export function raceShape(raceId: string): { office: "senate" | "house"; district: string | null } { return raceId.includes("-senate-") ? { office: "senate", district: null } : { office: "house", district: raceId.slice(-2) }; }

export async function RaceGuide({ race }: { race: RaceView }) {
  const state = stateConfig();
  const pair = defaultPair(race);
  const compareHref = pair ? `/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}` : null;
  const news = await newsForRace( race.raceId, race.people.map((person) => person.id), );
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
      panel: (<>
          {statements.length > 0 ? (<><h3 className="sub-h">What the candidates said</h3><NewsList items={statements} /></>) : null}
          <h3 className="sub-h">Timeline</h3>
          {timeline.length > 0 ? (<ol className="tl [&_time]:[font-size:16px] [&_time]:font-bold [&_time]:[color:var(--ink-2)] [&_time]:[font-variant-numeric:tabular-nums] [&_li]:[position:relative] [&_li]:[padding:0_0_24px_24px] [border-left:2px_solid_var(--line)] ml-[8px]">
              {timeline.map((item, index) => (<li key={`${item.date}-${index}`}><time dateTime={item.date}>{dayLabel(item.date)}</time><p>{item.text}</p><ExtLink className="srcl block text-[16px] text-(--ink-2) mt-[6px]" href={item.sourceUrl}>{item.sourceName}</ExtLink></li>))}
            </ol>) : (<Empty title="No updates yet." />)}
          {reporting.length > 0 ? (<><h3 className="sub-h">In the news</h3><NewsList items={reporting} /></>) : null}
        </>),
    },
  ];

  return (<div className="wrap">
      <Crumbs items={[
          { href: "/", label: "Home" },
          { href: statePath(state), label: "Election Map" },
          { href: `${statePath(state)}${race.office === "house" ? "?view=congressional" : ""}`, label: "Federal" },
          { label: race.office === "senate" ? race.title : `${state.code}-${Number(race.district)} · U.S. House` },
        ]}/>
      <div className="rp [@media(max-width:1100px)]:[grid-template-columns:minmax(0,_1fr)] grid grid-cols-[minmax(0,_1fr)_360px] gap-[40px] [align-items:start] mt-[8px]">
        <div className="rp-main min-w-0">
          <div className="rhead [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:[gap:20px] flex justify-between gap-[32px] items-start mt-[8px]"><h1 className="t-h1">{race.title}{race.subtitle ? <span className="t-h1-sub block [font:600_18px/1.4_var(--sans)] text-(--ink-2) mt-[4px] tracking-[0]">{race.subtitle}</span> : null}</h1></div>
          <ElectionNote raceId={race.raceId} />

          {pair ? (<div className="h2h [@media(max-width:360px)]:[grid-template-columns:minmax(0,_1fr)] [@media(max-width:760px)]:[grid-template-columns:minmax(0,_1fr)_minmax(0,_1fr)] [@media(max-width:760px)]:[gap:16px_12px] [@media(max-width:760px)]:[padding:18px_12px] grid grid-cols-[minmax(0,_1fr)_auto_minmax(0,_1fr)] gap-[24px] [align-items:start] mt-[28px] p-[28px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)]">
              <Side person={pair[0]} race={race} />
              <span className="h2h-vs [@media(max-width:760px)]:hidden [align-self:center] [font:700_28px/1.15_var(--serif)] text-(--text) tracking-[.04em]" aria-hidden="true">VS</span>
              <Side person={pair[1]} race={race} />
            </div>) : null}
          {pair ? (<p className="h2h-src [@media(max-width:760px)]:[text-align:left] [&_a]:[color:var(--text-muted)] mt-[10px] text-[14px] text-(--text-muted) [text-align:right]">Money: FEC candidate totals.{" "}<ExtLink className="xl" href={KY_BALLOT_SOURCES[2].url} icon>Source</ExtLink></p>) : null}

          {others.length > 0 ? (<Section headingId="h-all" title={pair ? "Also on the ballot" : "Everyone on the ballot"} className="sec rp-all mt-[24px]" titleClassName="sub-h"><RaceCards race={{ ...race, people: others }} /></Section>) : null}
          <div className="ract flex-none flex flex-wrap gap-3 items-center mt-4 justify-start">
            {pair && compareHref ? (<Button variant="secondary" href={compareHref}>Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}<Icon name="right" size="sm" /></Button>) : null}
            <FollowButton type="race" id={race.raceId} name={race.title} label="Follow race" />
          </div>

          {pair ? (<Section headingId="h-issues" title="Side by side, issue by issue" titleClassName="sec-t sm"><IssueRows pair={pair} />{compareHref ? (<p className="tabfoot mt-[24px]"><TextLink href={compareHref}>Read the full statements side by side</TextLink></p>) : null}</Section>) : null}

          <div className="rp-two [@media(max-width:1100px)]:[grid-template-columns:minmax(0,_1fr)] grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] gap-4 [margin:32px_0_40px] [align-items:start]">
            {pair ? (<section className="rp-box [padding:22px_24px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] min-w-0" aria-labelledby="h-report">
                <h2 id="h-report" className="[font:700_18px/1.2_var(--serif)] text-(--text) mb-[14px]">Report: where they stand</h2>
                <RaceReport raceId={race.raceId} compareHref={compareHref} />
              </section>) : null}
            <section className="rp-box [padding:22px_24px] rounded-card [background:var(--surface)] [border:1px_solid_var(--border)] min-w-0" aria-labelledby="h-contact">
              <h2 id="h-contact" className="[font:700_18px/1.2_var(--serif)] text-(--text) mb-[14px]">Contact &amp; social</h2>
              <Contact people={pair ?? race.people} /></section>
          </div>

          <Tabs label="About this race" tabs={tabs} aliases={OLD_TABS} />
          <p className="page-f"><ReportButton /><TextLink href="/sources">Sources</TextLink><TextLink href={statePath(state)}>All {state.name} races</TextLink></p>
          <details className="how mt-[24px] text-[16px]">
            <summary>Sources and method</summary>
            <div className="how-b text-(--ink-2) max-w-[60ch] pb-[8px]">
              The two candidates who raised the most are shown side by side.{" "}
              {winnerName(race.raceId) ? "In lists, the winner comes first. The rest follow the printed ballot: " : "Other candidates follow the printed ballot: "}A to Z by last name, then
              write-in candidates.</div></details>
        </div>
        <aside className="rp-ask [@media(max-width:1100px)]:[position:static] [@media(max-width:1100px)]:[max-height:none] [@media(max-width:1100px)]:[overflow:visible] [position:sticky] [top:calc(var(--hdr-h)_+_16px)] [max-height:calc(100vh_-_var(--hdr-h)_-_32px)] [overflow-y:auto] rounded-card" aria-label="Ask about this race"><AskChat raceId={race.raceId} place={place} prompts={questions} state={state.code} /></aside></div></div>);
}
