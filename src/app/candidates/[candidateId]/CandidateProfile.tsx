import { Disclosure } from "@/components/blocks";
import { Button, Icon, TextLink, NavigationLink as Link, Crumbs, Face, PartyTag } from "@/components/ui"; import { PageHeader, Section, SourceFooter } from "@/components/layout";
import { loadPerson, newsForPerson, mainRival, personRecord, splitSentence, KY_BALLOT_SOURCES } from "@/lib/view";  import { FollowButton } from "@/components/tv/client/Follow";
import { More } from "@/components/tv/client/More";
import { ReportButton } from "@/components/tv/client/Report";
import { SourceText, sourceHost } from "@/components/tv/SourceText";
import { FundingBlock } from "@/components/tv/money"; import { VoteRecord } from "@/components/tv/RaceCard"; import { dayLabel, stateConfig, initials, lastName } from "@/lib/model";

type Fact = ReturnType<typeof personRecord>["facts"][number];
function FactRow({ fact }: { fact: Fact }) { return (<div><dt>{fact.term}</dt><dd>{fact.text}{fact.muted ? (<>{" "}<span className="muted">{fact.muted}</span></>) : null}{fact.hint ? <span className="block mt-2 muted">{fact.hint}</span> : null}</dd></div>); }
export async function CandidateProfile({ person }: { person: NonNullable<ReturnType<typeof loadPerson>> }) { const state = stateConfig(); const race = person.race; const record = personRecord(person); const rival = mainRival(race, person.id); const news = await newsForPerson(person.id, { visible: false });
  const others = race.people.filter((row) => row.id !== person.id); const website = record.profile.website;
  const surname = lastName(person.name); const facts = record.facts.filter((fact) => !/^House vote/.test(fact.term));
  const keyFact = facts.find((fact) => fact.term === "Public service") ?? facts.find((fact) => fact.term === "Career") ?? facts[0] ?? null; const moreFacts = facts.filter((fact) => fact !== keyFact); const factSources = [ ...new Map( [
        person.filing ? { label: `${state.filings.name} filing`, url: person.filing.url } : null, person.writeIn ? { label: state.filings.name, url: state.filings.href } : { label: "Clerk of the U.S. House, nominations", url: KY_BALLOT_SOURCES[1].url, }, ...facts.flatMap((fact) => fact.sources), ]
       .filter((source): source is { label: string; url: string } => Boolean(source)) .map((source) => [source.url, source]), ).values(), ]; const single = record.claims.length === 1;
  const jumps = [
    ["#facts", "Key facts"],
    ["#own", "In their own words"],
    ["#money", "Campaign money"],
    ...(news.length > 0 ? [["#updates", `News (${news.length})`]] : []),
  ];
  const websiteHost = website ? sourceHost(website.url) : null;
  return (<div className="wrap page-root detail-page">
      <Crumbs items={[{ href: "/", label: "Home" }, { href: "/candidates", label: "Candidates" }, { href: `/races/${race.raceId}`, label: race.title }, { label: person.name }]} /> <div className="frame prof mt-6">
        <div className="prof-grid">
          <div className={`pph relative rounded-card overflow-hidden ${person.party.key}`}>
            {person.photo ? (<img src={person.photo.src ?? person.photo.small ?? ""} alt={`Portrait of ${person.name}`} width={400} height={500} />) : (<div className="pph-none"><span className="pph-ini" aria-hidden="true">{initials(person.name)}</span><span>No photo</span></div>)}
          </div>
          <div>
            <PageHeader title={person.name} />
            <p className="pline flex flex-wrap items-center gap-3 mt-3 muted">
              <PartyTag party={person.party} size="sm" />
              <span><TextLink href={`/races/${race.raceId}`}>{race.runningFor}</TextLink></span>
              <span>{person.filing ? `Filed to run on ${person.filing.label}` : "Filing not in our records"}</span>
            </p>
          </div>
          <div className="prof-acts">
            {rival ? (<Button variant="primary" href={`/races/${race.raceId}/compare?a=${person.id}&b=${rival.id}`}>Compare with {lastName(rival.name)}<Icon name="right" size="sm" /></Button>) : null}
            <FollowButton type="candidate" id={person.id} name={person.name} />
            <ReportButton candidateId={person.id} className="frame-btn" />
          </div>
        </div>
        {person.photo ? (<p className="credit frame-f">Photo: <TextLink href="/sources#credits">{person.photo.license.startsWith("CC") ? `${person.photo.credit}, ${person.photo.license}` : person.photo.credit}</TextLink></p>) : null}
      </div>
      <nav className="jump flex items-center gap-3 md:flex-wrap mt-4 p-3 rounded-card jump-bar" aria-labelledby="jump-l">
        <span id="jump-l">On this page</span>
        {jumps.map(([href, label]) => (<a key={href} className="no-underline" href={href}>{label}</a>))}
      </nav>
      <Section id="facts" headingId="h-vf" title="Key facts">
        <div className="frame">
          {keyFact ? (<dl className="facts"><FactRow fact={keyFact} /></dl>) : (<p className="missing-record frame-b">No other facts in our records.</p>)}
          {moreFacts.length > 0 ? (<Disclosure className="srcd" label={<>More about {surname}</>}><dl className="facts">{moreFacts.map((fact, index) => (<FactRow key={`${fact.term}-${index}`} fact={fact} />))}</dl></Disclosure>) : null}
          <SourceFooter summary="Sources"><ul className="grid gap-1">{factSources.map((source) => (<li key={source.url}><SourceText href={source.url}>{source.label}</SourceText></li>))}</ul></SourceFooter>
        </div>
      </Section>
      <Section id="own" headingId="h-own" title="In their own words" className="sec rounded-none p-0"> <p className="sec-sub">What {surname} or the campaign has said.</p>
        <div className={single ? "mt-4" : "grid md:grid-cols-2 gap-4 mt-4"}> {record.claims.map((group, index) => (<div className="frame md:last:odd:col-span-2" key={`${group.source.url}-${index}`}> <div className={single && group.items.length > 1 ? "grid gap-x-8 gap-y-6 md:grid-cols-2 cells" : "cells"}> {group.items.map((item, itemIndex) => { const [first, rest] = splitSentence(item.text);
                return (<div key={`${item.heading}-${itemIndex}`}> <h3>{item.heading}{item.tag ? (<>{" "}<span className="ui-badge muted ml-2">{item.tag}</span></>) : null}</h3>
                    {item.parts ? (<p>{item.parts.map((part, partIndex) => (<span key={partIndex}>{partIndex > 0 ? <br /> : null}{part.text}{part.muted ? (<>{" "}<span className="muted">{part.muted}</span></>) : null}</span>))}</p>) : rest ? (<p><More short={first} rest={rest} context={`${surname}'s ${item.heading.toLowerCase()} statement`} /></p>) : (<p>{item.text}</p>)}</div>); })} </div>
              <SourceFooter summary="Sources"> <p className="muted my-4"><SourceText href={group.source.url}>{group.source.label}</SourceText>{group.source.date ? `, ${dayLabel(group.source.date)}` : null}</p></SourceFooter></div>))} </div>
        <div className="frame mt-4">
          {record.claims.length === 0 ? <p className="missing-record frame-b">No sourced statements in our records.</p> : null}
          {record.missingIssues.length > 0 ? <p className="missing-record frame-b">No sourced statement: {record.missingIssues.join(", ")}.</p> : null}
          {websiteHost ? (
            <p className="frame-b">{website?.kind === "office" ? "Official website" : "Campaign website"}: {websiteHost}</p>
          ) : null}
        </div>
      </Section> <Section id="money" headingId="h-mo" title="Campaign money"> <div className="frame"><div className="fund"><FundingBlock name={person.name} row={person.funding} /></div></div>
        {person.funding?.status === "ok" ? (<p className="mt-3 flex flex-wrap gap-3"><Button variant="primary" href={`/finance/candidates/${person.id}`}><Icon name="money" size="sm" />See who funds {person.name}</Button></p>) : null} </Section> <div className="frame mt-8">
        {news.length > 0 ? (<Disclosure id="updates" card label={<>News ({news.length})</>}>
            <div className="p-3"><ul className={nliteClasses}>{news.map((item) => (<li key={item.url}><span className="font-semibold">{item.title}</span><span className="flex flex-wrap gap-3 muted">{item.source} · {dayLabel(item.date)}</span>{item.races.length ? <span className="flex flex-wrap gap-3">{item.races.map((row) => <TextLink key={row.raceId} href={`/races/${row.raceId}`}>See {row.short}</TextLink>)}</span> : null}</li>))}</ul></div> </Disclosure>) : null}
        {record.profile.votes.length > 0 ? (<Disclosure id="record" card label={<>Voting record ({record.profile.votes.length})</>}><div className="p-3"><VoteRecord votes={record.profile.votes} /></div></Disclosure>) : null}
        {record.profile.endorsements.length > 0 ? (<Disclosure id="endorsements" card label={<>Endorsements ({record.profile.endorsements.length})</>}>
            <div className="p-3"><ul className={nliteClasses}>{record.profile.endorsements.map((row) => (<li key={`${row.text}-${row.sourceUrl}`}>{row.text}<span className="flex flex-wrap gap-3 muted"><SourceText href={row.sourceUrl}>{row.sourceName}</SourceText></span></li>))}</ul></div> </Disclosure>) : null}
        {others.length > 0 ? (<Disclosure id="also" card label={<>Also running ({others.length})</>}>
            <div className="p-3"><ul className="ptiles" role="list">{others.map((row) => (<li key={row.id}><Link className="ptile no-underline" href={`/candidates/${row.id}`}><Face person={row} /><span><b>{row.name}</b></span></Link></li>))}</ul></div> </Disclosure>) : null}</div></div>); }
 const nliteClasses = "nlite m-0 p-0";
