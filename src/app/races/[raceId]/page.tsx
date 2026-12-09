import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FollowButton } from "@/components/tv/client/Follow";
import { RaceAsk } from "@/components/tv/client/RaceAsk";
import { RaceReport } from "@/components/tv/client/RaceReport";
import { ReportButton } from "@/components/tv/client/Report";
import { Tabs } from "@/components/tv/client/Tabs";
import { Crumbs, Empty, Face } from "@/components/tv/bits";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/tv/Icon";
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
import { hasFullGuide, stateConfig, stateForFederalRaceId, statePath, type FederalStateConfig } from "@/lib/states";
import { federalRaceFor, federalRaceTitle } from "@/lib/tv/federal";
import { raceQuestions } from "@/lib/tv/ask";
import { newsForRace } from "@/lib/tv/news";
import { initials, lastName } from "@/lib/tv/party";
import { splitSentence } from "@/lib/tv/short-line";
import { allRaces, defaultPair, isHouseVote, raceView, stanceFor, voteChoice, type PersonView, type RaceView } from "@/lib/tv/people";
import { raceTimeline, recordNote } from "@/lib/tv/race-extra";
import { isWinner, winnerName } from "@/lib/tv/results-gate";

export const revalidate = 3600;
export const runtime = "nodejs";

const OLD_TABS = { overview: "record", issues: "record", finance: "money", statements: "news", polls: "record" };

type PageProps = { params: Promise<{ raceId: string }> };

export function generateStaticParams() {
  return allRaces().map((race) => ({ raceId: race.raceId }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const raceId = (await params).raceId;
  const race = raceView(raceId);
  const federal = race ? null : federalState(raceId);
  if (federal) {
    const title = federalRaceTitle(raceShape(raceId), federal.name);
    return {
      alternates: { canonical: `/races/${raceId}` },
      title,
      description: `People who filed FEC Form 2 for ${title}, and who holds the seat now.`,
    };
  }
  if (!race) return { title: "Race not found" };
  return {
    alternates: { canonical: `/races/${race.raceId}` },
    title: `${race.title}, ${stateConfig().name}`,
    description: `Everyone running for ${race.title} in ${stateConfig().name}, with sourced facts, positions and campaign money.`,
  };
}

function Stat({ term, value }: { term: string; value: number | null | undefined }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd className="num">{value == null ? "No FEC report" : shortMoney(value)}</dd>
    </div>
  );
}

/** One side of the head-to-head: big photo in a party ring, the party name, then the money and facts on file. */
function Side({ person, race }: { person: PersonView; race: RaceView }) {
  const src = person.photo?.src ?? person.photo?.small ?? null;
  const endorsements = profileFor(person.id).endorsements.length;
  const funding = person.funding?.status === "ok" ? person.funding : null;
  return (
    <div className={`h2h-s ${person.party.key}`}>
      <Link className="h2h-who" href={`/candidates/${person.id}`}>
        <span className={`h2h-ph ${person.party.key}`}>{src ? <img src={src} alt="" loading="eager" width={168} height={168} /> : <span className="ini">{initials(person.name)}</span>}</span>
        <span className="h2h-n">{person.name}</span>
      </Link>
      <p className={`pt ${person.party.key}`}>
        {person.party.tag}
        {isWinner(race.raceId, person.name) ? <span className="won-h">Won</span> : null}
      </p>
      <dl className="h2h-st">
        <Stat term="Raised" value={funding?.receipts} />
        <Stat term="Spent" value={funding?.disbursements} />
        <Stat term="Cash on hand" value={funding?.cash} />
        {endorsements > 0 ? (
          <div>
            <dt>Endorsements</dt>
            <dd className="num">{endorsements}</dd>
          </div>
        ) : null}
      </dl>
      {person.oneLine ? <p className="h2h-f">{person.oneLine}</p> : null}
    </div>
  );
}

/** Each issue is one row with both candidates’ statements next to each other. */
function IssueRows({ pair }: { pair: [PersonView, PersonView] }) {
  const [a, b] = pair;
  const cell = (person: PersonView, issueId: string) => {
    const stance = stanceFor(person.id, issueId);
    if (!stance) return <p className="is-s none">No statement from {lastName(person.name)} in our records.</p>;
    const vote = isHouseVote(stance) ? voteChoice(stance.text) : null;
    return (
      <>
        <p className="is-s">
          <span className="is-w">{lastName(person.name)}: </span>
          {isHouseVote(stance) ? (
            <>
              <span className="vtag">House vote</span>{" "}
            </>
          ) : null}
          {splitSentence(stance.text)[0]}
        </p>
        <p className="is-m">
          <time dateTime={stance.sourceDate}>{dayLabel(stance.sourceDate)}</time>{" "}
          <ExtLink className="srcx" href={stance.sourceUrl} title={stance.sourceName}>
            {stance.sourceName.split(",")[0]}
          </ExtLink>
          {vote ? <span className="hint"> · Vote: {vote}</span> : null}
        </p>
      </>
    );
  };
  return (
    <div className="is">
      <div className="is-hd" aria-hidden="true">
        <span>{a.name}</span>
        <span>Issue</span>
        <span>{b.name}</span>
      </div>
      <ul role="list">
        {stanceIssues().map((issue) => (
          <li key={issue.id} className="is-r">
            <h3 className="is-i">{issue.label}</h3>
            <div className="is-a">{cell(a, issue.id)}</div>
            <div className="is-b">{cell(b, issue.id)}</div>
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
      <ul className="ct-g" role="list">
        {people.map((person) => {
          const profile = profileFor(person.id);
          const social = uniqueSocial(profile.social);
          return (
            <li key={person.id} className="ct-c">
              <h3>
                <Face person={person} />
                <span>
                  {person.name}
                  <span className={`pt ${person.party.key}`}>{person.party.tag}</span>
                </span>
              </h3>
              {person.website || social.length ? (
                <div className="chips">
                  {person.website ? (
                    <ExtLink className="chip" href={person.website.url}>
                      <Icon name="link" size="sm" />
                      Website
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ) : null}
                  {social.map((row) => (
                    <ExtLink key={row.url} className="chip" href={row.url} label={row.kind === "office" ? "official office" : "campaign"}>
                      {row.platform}
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ))}
                </div>
              ) : (
                <p className="muted">No website or social accounts in our records.</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="ct-soon">
        <span className="soon">Coming next</span> Their latest posts from X, Facebook and Instagram, shown with each platform’s own embed.
      </p>
    </>
  );
}

function Record({ race }: { race: RaceView }) {
  return (
    <>
      {race.people.map((person) => {
        const votes = profileFor(person.id).votes;
        return (
          <div className="recblk" key={person.id}>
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
              <p className="muted">{recordNote(person)}</p>
            )}
          </div>
        );
      })}
      <p className="src">
        Source:{" "}
        <ExtLink className="xl" href="https://clerk.house.gov/Votes" icon>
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
      <details className="srcd">
        <summary>Sources</summary>
        <p className="fnote">
          <ExtLink className="xl" href={KY_BALLOT_SOURCES[2].url} icon>
            FEC candidate totals
          </ExtLink>
        </p>
      </details>
    </>
  );
}

function federalState(raceId: string): FederalStateConfig | null {
  const state = stateForFederalRaceId(raceId);
  return state && !hasFullGuide(state) && raceId.startsWith(`${state.cycle}-`) ? state : null;
}

function raceShape(raceId: string): { office: "senate" | "house"; district: string | null } {
  return raceId.includes("-senate-") ? { office: "senate", district: null } : { office: "house", district: raceId.slice(-2) };
}

async function FederalRacePage({ raceId, state }: { raceId: string; state: FederalStateConfig }) {
  const found = await federalRaceFor(state, raceId);
  if (found === null) notFound();
  const title = federalRaceTitle(raceShape(raceId), state.name);
  const holders = memberForRace(raceId);
  return (
    <div className="wrap page-root">
      <Crumbs items={[{ href: "/", label: "Home" }, { href: statePath(state), label: state.name }, { label: title }]} />
      <h1 className="t-h1 pt">{title}</h1>
      <p className="lede">
        {holders.length
          ? `Held now by ${holders.map((member) => `${member.name} (${member.party})`).join(" and ")}.`
          : "No current officeholder for this seat in our records."}{" "}
        General election: {dayLabel(state.generalElection)}.
      </p>
      {found === "missing" ? (
        <p className="em-soon">
          <span className="soon">Coming next</span> The FEC filing records for this race did not load. Try again shortly.
        </p>
      ) : (
        <ul className="fr-l" role="list">
          <FederalRaceRow race={found} />
        </ul>
      )}
      <p className="src">
        Source:{" "}
        <ExtLink className="xl" href={found !== "missing" && found.sourceUrl ? found.sourceUrl : "https://www.fec.gov/data/"} icon>
          Federal Election Commission (FEC) Form 2 filings
        </ExtLink>
        ;{" "}
        <ExtLink className="xl" href={CONGRESS_SOURCE.href} icon>
          {CONGRESS_SOURCE.name}
        </ExtLink>
      </p>
      <p className="em-soon">
        <span className="soon">Coming next</span> The certified ballot, positions and campaign money for this race.
      </p>
      <p>
        <Link className="btn ghost sm" href={statePath(state)}>
          All {state.name} races
        </Link>
      </p>
    </div>
  );
}

export default async function RacePage({ params }: PageProps) {
  const raceId = (await params).raceId;
  const race = raceView(raceId);
  if (!race) {
    const state = federalState(raceId);
    if (state) return <FederalRacePage raceId={raceId} state={state} />;
    notFound();
  }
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
              <h3 className="sub-h">What the candidates said</h3>
              <NewsList items={statements} />
            </>
          ) : null}
          <h3 className="sub-h">Timeline</h3>
          {timeline.length > 0 ? (
            <ol className="tl">
              {timeline.map((item, index) => (
                <li key={`${item.date}-${index}`}>
                  <time dateTime={item.date}>{dayLabel(item.date)}</time>
                  <p>{item.text}</p>
                  <ExtLink className="srcl" href={item.sourceUrl}>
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
              <h3 className="sub-h">In the news</h3>
              <NewsList items={reporting} />
            </>
          ) : null}
        </>
      ),
    },
  ];

  return (
    <div className="wrap">
      <Crumbs
        items={[
          { href: "/", label: "Home" },
          { href: statePath(state), label: "Election Map" },
          { href: `${statePath(state)}${race.office === "house" ? "?view=congressional" : ""}`, label: "Federal" },
          { label: race.office === "senate" ? race.title : `${state.code}-${Number(race.district)} · U.S. House` },
        ]}
      />
      <div className="rp">
        <div className="rp-main">
          <div className="rhead">
            <h1 className="t-h1">
              {race.title}
              {race.subtitle ? <span className="t-h1-sub">{race.subtitle}</span> : null}
            </h1>
          </div>
          <ElectionNote raceId={race.raceId} />

          {pair ? (
            <div className="h2h">
              <Side person={pair[0]} race={race} />
              <span className="h2h-vs" aria-hidden="true">
                VS
              </span>
              <Side person={pair[1]} race={race} />
            </div>
          ) : null}
          {pair ? (
            <p className="h2h-src">
              Money: FEC candidate totals.{" "}
              <ExtLink className="xl" href={KY_BALLOT_SOURCES[2].url} icon>
                Source
              </ExtLink>
            </p>
          ) : null}

          {others.length > 0 ? (
            <section className="sec rp-all" aria-labelledby="h-all">
              <h2 id="h-all" className="sub-h">
                {pair ? "Also on the ballot" : "Everyone on the ballot"}
              </h2>
              <RaceCards race={{ ...race, people: others }} />
            </section>
          ) : null}
          <div className="ract">
            {pair && compareHref ? (
              <Link className="btn outline" href={compareHref}>
                Compare {lastName(pair[0].name)} and {lastName(pair[1].name)}
                <Icon name="right" size="sm" />
              </Link>
            ) : null}
            <FollowButton id={race.raceId} name={race.title} label="Follow race" />
          </div>

          {pair ? (
            <section className="sec" aria-labelledby="h-issues">
              <h2 id="h-issues" className="sec-t sm">
                Side by side, issue by issue
              </h2>
              <IssueRows pair={pair} />
              {compareHref ? (
                <p className="tabfoot">
                  <Link href={compareHref}>Read the full statements side by side</Link>
                </p>
              ) : null}
            </section>
          ) : null}

          <div className="rp-two">
            {pair ? (
              <section className="rp-box" aria-labelledby="h-report">
                <h2 id="h-report" className="rp-bt">
                  Report: where they stand
                </h2>
                <RaceReport raceId={race.raceId} compareHref={compareHref} />
              </section>
            ) : null}
            <section className="rp-box" aria-labelledby="h-contact">
              <h2 id="h-contact" className="rp-bt">
                Contact &amp; social
              </h2>
              <Contact people={pair ?? race.people} />
            </section>
          </div>

          <Tabs label="About this race" tabs={tabs} aliases={OLD_TABS} />
          <p className="page-f">
            <ReportButton />
            <Link href="/sources">Sources</Link>
            <Link href={statePath(state)}>All {state.name} races</Link>
          </p>
          <details className="how">
            <summary>Sources and method</summary>
            <div className="how-b">
              The two candidates who raised the most are shown side by side.{" "}
              {winnerName(race.raceId) ? "In lists, the winner comes first. The rest follow the printed ballot: " : "Other candidates follow the printed ballot: "}A to Z by last name, then
              write-in candidates.
            </div>
          </details>
        </div>
        <aside className="rp-ask" aria-label="Ask about this race">
          <RaceAsk raceId={race.raceId} place={place} questions={questions} state={state.code} />
        </aside>
      </div>
    </div>
  );
}
