import { Disclosure } from "@/components/blocks";
import { Button, TextLink, NavigationLink as Link, Crumbs, Empty, Face } from "@/components/ui"; import { PageHeader, SourceFooter, Section } from "@/components/layout";
import { FollowButton } from "@/components/tv/client/Follow"; import { AskChat } from "@/components/chat";
import { RaceReport } from "@/components/tv/client/RaceReport";
import { Tabs } from "@/components/tv/client/Tabs";
import { NewsList, RaceCards, VoteRecord } from "@/components/tv/RaceCard"; import { MoneyList } from "@/components/tv/money"; import { PersonPortrait, PortraitCredit } from "@/components/tv/PersonPortrait";
import { ExploreLinks } from "@/components/tv/ExploreLinks";
import { SourceText } from "@/components/tv/SourceText";
import { shortMoney, lastName, dayLabel, stateConfig, statePath } from "@/lib/model";
import { KY_BALLOT_SOURCES, profileFor, pairedStances, raceQuestions, newsForRace, splitSentence, defaultPair, isHouseVote, type Stance, voteChoice, type PersonView, type RaceView, raceTimeline, recordNote } from "@/lib/view";

const OLD_TABS = { overview: "record", issues: "record", finance: "money", statements: "news", polls: "record" };
function Stat({ term, value }: { term: string; value: number | null | undefined }) { return (<div className="row-span-2 grid grid-rows-subgrid"><dt>{term}</dt><dd className="num tabular-nums">{value == null ? "No FEC report" : shortMoney(value)}</dd></div>); }
function Side({ person }: { person: PersonView }) { const endorsements = profileFor(person.id).endorsements.length; const funding = person.funding?.status === "ok" ? person.funding : null;
  return (<div className={`flex flex-col items-center text-center gap-2 min-w-0 ${person.party.key}`}> <Link data-block className="flex flex-col items-center gap-3 no-underline rounded-card" href={`/candidates/${person.id}`}>
        <PersonPortrait name={person.name} photo={person.photo} width={148} height={185} eager preferFull />
        <span className="text-xl font-semibold">{person.name}</span> </Link> <PortraitCredit photo={person.photo} /> <p className="flex flex-wrap items-center justify-center gap-2 min-h-8"><span className={`pt font-semibold ${person.party.key}`}>{person.party.tag}</span></p>
      <dl className="grid grid-cols-3 gap-2 tabular-nums w-full mt-1 text-sm"> <Stat term="Raised" value={funding?.receipts} /> <Stat term="Spent" value={funding?.disbursements} /> <Stat term="Cash on hand" value={funding?.cash} />
        {endorsements > 0 ? (<div className="col-span-3"><dt>Endorsements</dt><dd className="num tabular-nums">{endorsements}</dd></div>) : null} </dl> {person.oneLine ? <p className="muted">{person.oneLine}</p> : null}</div>); }
function IssueRows({ pair }: { pair: [PersonView, PersonView] }) { const [a, b] = pair; const cell = (person: PersonView, stance: Stance | null) => { if (!stance) return <p className="muted">No statement from {lastName(person.name)} in our records.</p>;
    const vote = isHouseVote(stance) ? voteChoice(stance.text) : null; return (<> <p> <span className="md:sr-only font-semibold">{lastName(person.name)}: </span> {isHouseVote(stance) ? (<><span className="ui-badge">House vote</span>{" "}</>) : null}
          {splitSentence(stance.text)[0]} </p> <p className="mt-2 muted"> <time dateTime={stance.sourceDate}>{dayLabel(stance.sourceDate)}</time>{" "} <SourceText href={stance.sourceUrl}>{stance.sourceName.split(",")[0]}</SourceText>
          {vote ? <span className="block mt-2 muted">Vote: {vote}</span> : null}</p> </>); }; return (<div className="issue-table">
  <div className="issue-head" aria-hidden="true"><span>{a.name}</span><span>{b.name}</span></div>
  <ul className="issue-rows" role="list">
    {pairedStances(pair).map(({ issue, a: left, b: right }) => (<li key={issue.id} className="issue-row">
      <h3 className="issue-title">{issue.label}</h3>
      <div className="issue-cell">{cell(a, left)}</div>
      <div className="issue-cell">{cell(b, right)}</div>
    </li>))}
  </ul>
</div>); }
function Record({ race }: { race: RaceView }) { return (<div className="frame"> {race.people.map((person) => { const votes = profileFor(person.id).votes; return (<div className="frame-b" key={person.id}> <h3><Face person={person} />{person.name}</h3>
            {votes.length > 0 ? (<><VoteRecord votes={votes} first={4} more={false} />{votes.length > 4 ? <TextLink href={`/candidates/${person.id}#record`}>All {votes.length} votes</TextLink> : null}<SourceFooter source><SourceText href="https://clerk.house.gov/Votes">House Clerk roll-call votes</SourceText></SourceFooter></>) : (<p className="muted">{recordNote(person)}</p>)}</div>); })} </div>); }
function Finance({ race }: { race: RaceView }) { return (<><MoneyList race={race} framed /><SourceFooter summary="Sources"><p className="fnote"><SourceText href={KY_BALLOT_SOURCES[2].url}>FEC candidate totals</SourceText></p></SourceFooter></>); }
export async function RaceGuide({ race }: { race: RaceView }) { const state = stateConfig(); const pair = defaultPair(race); const compareHref = pair ? `/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}` : null;
  const news = await newsForRace( race.raceId, race.people.map((person) => person.id), { visible: false }); const statements = news.filter((item) => item.kind === "stmt"); const reporting = news.filter((item) => item.kind !== "stmt"); const timeline = raceTimeline(race);
  const place = race.office === "senate" ? "the Senate race" : race.short; const questions = pair ? ["How do these candidates differ?", ...raceQuestions(race)] : raceQuestions(race); const others = pair ? race.people.filter((person) => !pair.includes(person)) : race.people; const tabs = [
    { id: "record", label: "Voting record", panel: <Record race={race} /> }, { id: "money", label: "Money", panel: <Finance race={race} /> }, { id: "news", label: "News", panel: (<>
          {statements.length > 0 ? (<><h3 className="sub-h">What the candidates said</h3><div className="frame"><div className="frame-b"><NewsList items={statements} /></div></div></>) : null} <h3 className="sub-h">Timeline</h3> {timeline.length > 0 ? (<div className="frame"><ol className="log-rows" role="list">
              {timeline.map((item, index) => (<li key={`${item.date}-${index}`}><time dateTime={item.date}>{dayLabel(item.date)}</time><p>{item.text}</p><p className="muted mt-2"><SourceText href={item.sourceUrl}>{item.sourceName}</SourceText></p></li>))} </ol></div>) : (<Empty title="No updates yet." />)}
          {reporting.length > 0 ? (<><h3 className="sub-h">In the news</h3><div className="frame"><div className="frame-b"><NewsList items={reporting} /></div></div></>) : null} </>), }, ]; return (<div className="wrap page-root"> <Crumbs items={[ { href: "/", label: "Home" }, { href: statePath(state), label: "Election Map" },
          { href: `${statePath(state)}${race.office === "house" ? "?view=congressional" : ""}`, label: "Federal" }, { label: race.office === "senate" ? `${race.title}, ${state.name}` : `${state.name} District ${Number(race.district)} · U.S. House` }, ]}/> <div className="race-layout grid gap-10 mt-2"> <div className="min-w-0 detail-page">
          <PageHeader title={`${race.title}, ${state.name}`} lede={race.subtitle} /> {pair ? (<div className="frame mt-7"><div className="h2h grid md:grid-cols-2 gap-6 p-7 rounded-card card">
              <Side person={pair[0]} /> <Side person={pair[1]} /> </div><p className="frame-f muted">Money: FEC candidate totals.{" "}<SourceText href={KY_BALLOT_SOURCES[2].url}>Source</SourceText>{" "}<TextLink href="/sources#credits">Photo credits</TextLink></p></div>) : null}
          {others.length > 0 ? (<Section headingId="h-all" title={pair ? "Also on the ballot" : "Everyone on the ballot"} className="sec mt-6" titleClassName="sub-h"><RaceCards race={{ ...race, people: others }} /></Section>) : null}
          {pair ? (<Section headingId="h-issues" title="Side by side, issue by issue" titleClassName="sec-t sm"><div className="frame"><IssueRows pair={pair} />{compareHref ? (<div className="frame-f"><Button variant="secondary" href={compareHref}>Read the full statements side by side</Button></div>) : null}</div></Section>) : null}
          <div className="grid gap-4 my-4 items-start"> {pair ? (<section className="frame min-w-0" aria-labelledby="h-report"> <div className="frame-b"><h2 id="h-report" className="font-semibold mb-4">Report: where they stand</h2> <RaceReport raceId={race.raceId} compareHref={compareHref} /></div>
              </section>) : null} </div>
          <Tabs label="About this race" tabs={tabs} aliases={OLD_TABS} /> <div className="frame mt-6"><div className="frame-b frame-acts"><FollowButton type="race" id={race.raceId} name={race.title} label="Follow race" /></div> <Disclosure className="srcd" label={<>Sources and method</>}>
            <div className="muted pb-2"> The two candidates who raised the most are shown side by side.{" "} Other candidates follow the printed ballot:{" "}A to Z by last name, then
              write-in candidates.</div></Disclosure></div> <ExploreLinks state={state} /> </div> <aside className="rounded-card" aria-label="Ask about this race"><AskChat raceId={race.raceId} place={place} prompts={questions} state={state.code} /></aside></div></div>); }
