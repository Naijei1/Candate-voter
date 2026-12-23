import { Disclosure } from "@/components/blocks";
import { Portrait, Button, Icon, TextLink, NavigationLink as Link, Crumbs, Empty, Face, NextNote } from "@/components/ui"; import { PageHeader, SourceFooter, PageShell, Section } from "@/components/layout";
import { notFound } from "next/navigation"; import { FollowButton } from "@/components/tv/client/Follow"; import { AskChat } from "@/components/chat";
import { RaceReport } from "@/components/tv/client/RaceReport";
import { ReportButton } from "@/components/tv/client/Report";
import { Tabs } from "@/components/tv/client/Tabs";
import { ExtLink } from "@/components/tv/ExtLink"; import { NewsList, RaceCards, VoteRecord, FederalRaceRow } from "@/components/tv/RaceCard"; import { MoneyList } from "@/components/tv/money";
import { shortMoney, initials, lastName, dayLabel, stateConfig, statePath, type FederalStateConfig } from "@/lib/model";
import { KY_BALLOT_SOURCES, profileFor, type SocialAccount, pairedStances, federalRaceFor, federalRaceTitle, raceQuestions, newsForRace, splitSentence, defaultPair, isHouseVote, type Stance, voteChoice, type PersonView, type RaceView, raceTimeline, recordNote } from "@/lib/view"; import { CONGRESS_SOURCE, memberForRace } from "@/lib/officials";

const OLD_TABS = { overview: "record", issues: "record", finance: "money", statements: "news", polls: "record" };
function Stat({ term, value }: { term: string; value: number | null | undefined }) { return (<div className="row-span-2 grid grid-rows-subgrid"><dt>{term}</dt><dd className="num tabular-nums">{value == null ? "No FEC report" : shortMoney(value)}</dd></div>); }
function Side({ person }: { person: PersonView }) { const src = person.photo?.src ?? person.photo?.small ?? null; const endorsements = profileFor(person.id).endorsements.length; const funding = person.funding?.status === "ok" ? person.funding : null;
  return (<div className={`flex flex-col items-center text-center gap-2 min-w-0 ${person.party.key}`}> <Link data-block className="flex flex-col items-center gap-3 no-underline rounded-card" href={`/candidates/${person.id}`}>
        <span className={`h2h-ph grid place-items-center w-37 h-37 rounded-ui overflow-hidden ${person.party.key}`}>{src ? <Portrait src={src} alt="" loading="eager" width={168} /> : <span className="ini">{initials(person.name)}</span>}</span>
        <span className="text-xl font-semibold">{person.name}</span> </Link> <p className="flex flex-wrap items-center justify-center gap-2 min-h-8"><span className={`pt font-semibold ${person.party.key}`}>{person.party.tag}</span></p>
      <dl className="grid grid-cols-3 gap-2 tabular-nums w-full mt-1 text-sm"> <Stat term="Raised" value={funding?.receipts} /> <Stat term="Spent" value={funding?.disbursements} /> <Stat term="Cash on hand" value={funding?.cash} />
        {endorsements > 0 ? (<div className="col-span-3"><dt>Endorsements</dt><dd className="num tabular-nums">{endorsements}</dd></div>) : null} </dl> {person.oneLine ? <p className="muted">{person.oneLine}</p> : null}</div>); }
function IssueRows({ pair }: { pair: [PersonView, PersonView] }) { const [a, b] = pair; const cell = (person: PersonView, stance: Stance | null) => { if (!stance) return <p className="muted">No statement from {lastName(person.name)} in our records.</p>;
    const vote = isHouseVote(stance) ? voteChoice(stance.text) : null; return (<> <p> <span className="md:hidden font-semibold">{lastName(person.name)}: </span> {isHouseVote(stance) ? (<><span className="ui-badge">House vote</span>{" "}</>) : null}
          {splitSentence(stance.text)[0]} </p> <p className="mt-2 muted"> <time dateTime={stance.sourceDate}>{dayLabel(stance.sourceDate)}</time>{" "} <ExtLink className="muted" href={stance.sourceUrl} title={stance.sourceName}>{stance.sourceName.split(",")[0]}</ExtLink>
          {vote ? <span className="block mt-2 muted">Vote: {vote}</span> : null}</p> </>); }; return (<div className="mt-4 rounded-card card p-3"> <div className="hidden md:grid md:grid-cols-3 gap-6 pb-3 border-b border-line text-sm font-semibold muted" aria-hidden="true"> <span>{a.name}</span> <span>Issue</span> <span>{b.name}</span> </div>
      <ul role="list"> {pairedStances(pair).map(({ issue, a: left, b: right }) => (<li key={issue.id} className="grid gap-6 md:grid-cols-3 py-5"> <h3 className="md:order-2">{issue.label}</h3> <div className="md:order-1">{cell(a, left)}</div> <div className="md:order-3">{cell(b, right)}</div></li>))}</ul></div>); }
function uniqueSocial(rows: SocialAccount[]): SocialAccount[] { return [...new Map(rows.map((row) => [row.url.replace(/\/+$/, "").toLowerCase(), row])).values()]; }
function ContactLinks({ title, website, rows }: { title: string; website: { url: string } | null; rows: SocialAccount[] }) {
  if (!website && !rows.length) return null;
  return (<div className="mt-3">
    <h4 className="text-sm font-semibold muted mb-2">{title}</h4>
    <div className="flex flex-wrap gap-3">
      {website ? (<ExtLink className="ui-btn ui-btn--sm ui-chip" href={website.url}><Icon name="link" size="sm" />Website<Icon name="ext" size="xs" /></ExtLink>) : null}
      {rows.map((row) => (<ExtLink key={row.url} className="ui-btn ui-btn--sm ui-chip" href={row.url} label={row.kind === "office" ? "official office" : "campaign"}>{row.platform}<Icon name="ext" size="xs" /></ExtLink>))}
    </div>
  </div>);
}
function Contact({ people }: { people: PersonView[] }) { return (<> <ul className="cells md:grid-cols-2" role="list"> {people.map((person) => { const profile = profileFor(person.id); const social = uniqueSocial(profile.social); const website = person.website ?? null; const officeSite = profile.website?.kind === "office"; return (<li key={person.id}>
              <h3><Face person={person} /><span>{person.name}<span className={`pt font-semibold ${person.party.key}`}>{person.party.tag}</span></span></h3> {person.website || social.length ? (<>
                  <ContactLinks title="Campaign" website={officeSite ? null : website} rows={social.filter((row) => row.kind !== "office")} />
                  <ContactLinks title="Official office" website={officeSite ? website : null} rows={social.filter((row) => row.kind === "office")} />
                </>) : (<p className="muted">No website or social accounts in our records.</p>)}</li>); })} </ul> <div className="frame-b"><NextNote className="muted">Their latest posts from X, Facebook and Instagram, shown with each platform’s own embed.</NextNote></div> </>); }
function Record({ race }: { race: RaceView }) { return (<div className="frame"> {race.people.map((person) => { const votes = profileFor(person.id).votes; return (<div className="frame-b" key={person.id}> <h3><Face person={person} />{person.name}</h3>
            {votes.length > 0 ? (<><VoteRecord votes={votes} first={4} more={false} />{votes.length > 4 ? <TextLink href={`/candidates/${person.id}#record`}>All {votes.length} votes</TextLink> : null}<SourceFooter source><ExtLink href="https://clerk.house.gov/Votes" icon>House Clerk roll-call votes</ExtLink></SourceFooter></>) : (<p className="muted">{recordNote(person)}</p>)}</div>); })} </div>); }
function Finance({ race }: { race: RaceView }) { return (<><MoneyList race={race} framed /><SourceFooter summary="Sources"><p className="fnote"><ExtLink href={KY_BALLOT_SOURCES[2].url} icon>FEC candidate totals</ExtLink></p></SourceFooter></>); }
export async function FederalRacePage({ raceId, state }: { raceId: string; state: FederalStateConfig }) { const found = await federalRaceFor(state, raceId); if (found === null) notFound(); const title = federalRaceTitle(raceShape(raceId), state.name); const holders = memberForRace(raceId);
  return (<PageShell className="detail-page" title={title} crumbs={[{ href: statePath(state), label: state.name }, { label: title }]} lede={<>{holders.length ? `Held now by ${holders.map((member) => `${member.name} (${member.party})`).join(" and ")}.` : "No current officeholder for this seat in our records."}{" "}General election: {dayLabel(state.generalElection)}.</>}>
      <div className="frame">
        {found === "missing" ? (<p className="frame-b">The FEC filing records for this race did not load. Try again shortly.</p>) : (<ul className="log-rows" role="list"><FederalRaceRow race={found} /></ul>)}
        <div className="frame-f"><SourceFooter className="src muted"> Source:{" "}
        <ExtLink href={found !== "missing" && found.sourceUrl ? found.sourceUrl : "https://www.fec.gov/data/"} icon>Federal Election Commission (FEC) Form 2 filings</ExtLink> ;{" "} <ExtLink href={CONGRESS_SOURCE.href} icon>{CONGRESS_SOURCE.name}</ExtLink> </SourceFooter></div>
        <div className="frame-b"><NextNote>The certified ballot, positions and campaign money for this race.</NextNote></div>
        <div className="frame-b frame-acts"><Button className="frame-btn" variant="ghost" size="sm" href={statePath(state)}>All {state.name} races</Button></div>
      </div></PageShell>); }
export function raceShape(raceId: string): { office: "senate" | "house"; district: string | null } { return raceId.includes("-senate-") ? { office: "senate", district: null } : { office: "house", district: raceId.slice(-2) }; }
export async function RaceGuide({ race }: { race: RaceView }) { const state = stateConfig(); const pair = defaultPair(race); const compareHref = pair ? `/races/${race.raceId}/compare?a=${pair[0].id}&b=${pair[1].id}` : null;
  const news = await newsForRace( race.raceId, race.people.map((person) => person.id), { visible: false }); const statements = news.filter((item) => item.kind === "stmt"); const reporting = news.filter((item) => item.kind !== "stmt"); const timeline = raceTimeline(race);
  const place = race.office === "senate" ? "the Senate race" : race.short; const questions = pair ? ["How do these candidates differ?", ...raceQuestions(race)] : raceQuestions(race); const others = pair ? race.people.filter((person) => !pair.includes(person)) : race.people; const tabs = [
    { id: "record", label: "Voting record", panel: <Record race={race} /> }, { id: "money", label: "Money", panel: <Finance race={race} /> }, { id: "news", label: "News", panel: (<>
          {statements.length > 0 ? (<><h3 className="sub-h">What the candidates said</h3><div className="frame"><div className="frame-b"><NewsList items={statements} /></div></div></>) : null} <h3 className="sub-h">Timeline</h3> {timeline.length > 0 ? (<div className="frame"><ol className="log-rows" role="list">
              {timeline.map((item, index) => (<li key={`${item.date}-${index}`}><time dateTime={item.date}>{dayLabel(item.date)}</time><p>{item.text}</p><ExtLink className="block muted mt-2" href={item.sourceUrl}>{item.sourceName}</ExtLink></li>))} </ol></div>) : (<Empty title="No updates yet." />)}
          {reporting.length > 0 ? (<><h3 className="sub-h">In the news</h3><div className="frame"><div className="frame-b"><NewsList items={reporting} /></div></div></>) : null} </>), }, ]; return (<div className="wrap page-root"> <Crumbs items={[ { href: "/", label: "Home" }, { href: statePath(state), label: "Election Map" },
          { href: `${statePath(state)}${race.office === "house" ? "?view=congressional" : ""}`, label: "Federal" }, { label: race.office === "senate" ? race.title : `${state.code}-${Number(race.district)} · U.S. House` }, ]}/> <div className="race-layout grid gap-10 mt-2"> <div className="min-w-0 detail-page">
          <PageHeader title={race.title} lede={race.subtitle} /> {pair ? (<div className="frame mt-7"><div className="h2h grid md:grid-cols-2 gap-6 p-7 rounded-card card">
              <Side person={pair[0]} /> <Side person={pair[1]} /> </div><p className="frame-f muted">Money: FEC candidate totals.{" "}<ExtLink href={KY_BALLOT_SOURCES[2].url} icon>Source</ExtLink></p></div>) : null}
          {others.length > 0 ? (<Section headingId="h-all" title={pair ? "Also on the ballot" : "Everyone on the ballot"} className="sec mt-6" titleClassName="sub-h"><RaceCards race={{ ...race, people: others }} /></Section>) : null}
          <div className="flex-none flex flex-wrap gap-3 items-center mt-4 justify-start"> {pair && compareHref ? (<Button variant="secondary" href={compareHref}>Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}<Icon name="right" size="sm" /></Button>) : null}
            <FollowButton type="race" id={race.raceId} name={race.title} label="Follow race" /> </div>
          {pair ? (<Section headingId="h-issues" title="Side by side, issue by issue" titleClassName="sec-t sm"><div className="frame"><IssueRows pair={pair} />{compareHref ? (<div className="frame-f"><Button variant="secondary" href={compareHref}>Read the full statements side by side</Button></div>) : null}</div></Section>) : null}
          <div className="grid gap-4 my-4 items-start"> {pair ? (<section className="frame min-w-0" aria-labelledby="h-report"> <div className="frame-b"><h2 id="h-report" className="font-semibold mb-4">Report: where they stand</h2> <RaceReport raceId={race.raceId} compareHref={compareHref} /></div>
              </section>) : null} <section className="frame min-w-0" aria-labelledby="h-contact"> <div className="frame-b"><h2 id="h-contact" className="font-semibold mb-4">Contact &amp; social</h2></div> <Contact people={pair ?? race.people} /></section> </div>
          <Tabs label="About this race" tabs={tabs} aliases={OLD_TABS} /> <div className="frame mt-6"><div className="frame-b frame-acts"><ReportButton className="frame-btn" /><TextLink className="frame-btn" href="/sources">Sources</TextLink><TextLink className="frame-btn" href={statePath(state)}>All {state.name} races</TextLink></div> <Disclosure className="srcd" label={<>Sources and method</>}>
            <div className="muted pb-2"> The two candidates who raised the most are shown side by side.{" "} Other candidates follow the printed ballot:{" "}A to Z by last name, then
              write-in candidates.</div></Disclosure></div> </div> <aside className="rounded-card" aria-label="Ask about this race"><AskChat raceId={race.raceId} place={place} prompts={questions} state={state.code} /></aside></div></div>); }
