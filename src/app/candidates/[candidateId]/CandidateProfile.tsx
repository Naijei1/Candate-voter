import { TextLink } from "@/components/ui/TextLink";
import { Section } from "@/components/page/Section";
import { SourceFooter } from "@/components/page/SourceFooter";
import { Button } from "@/components/ui";
import { loadPerson } from "@/lib/tv/loaders";
import Link from "next/link";
import { FollowButton } from "@/components/tv/client/Follow";
import { More } from "@/components/tv/client/More";
import { ReportButton } from "@/components/tv/client/Report";
import { Crumbs, Face, PartyTag, WonTag } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { FundingBlock } from "@/components/tv/Funding";
import { Icon } from "@/components/ui/Icon";
import { VoteRecord } from "@/components/tv/Votes";
import { dayLabel } from "@/lib/format";
import { KY_BALLOT_SOURCES } from "@/lib/site/ky-ballot";
import { stateConfig } from "@/lib/states";
import { MY_RACES_CRUMB } from "@/lib/tv/nav";
import { newsForPerson } from "@/lib/tv/news";
import { initials, lastName } from "@/lib/tv/party";
import { mainRival, personRecord } from "@/lib/tv/people";
import { isWinner } from "@/lib/tv/results-gate";
import { splitSentence } from "@/lib/tv/short-line";

type Fact = ReturnType<typeof personRecord>["facts"][number];

function FactRow({ fact }: { fact: Fact }) {
  return (
    <div>
      <dt>{fact.term}</dt>
      <dd>
        {fact.text}
        {fact.muted ? (
          <>
            {" "}
            <span className="muted text-(--ink-2)">{fact.muted}</span>
          </>
        ) : null}
        {fact.hint ? <span className="hint block mt-[6px] text-[16px] text-(--ink-2)">{fact.hint}</span> : null}
      </dd>
    </div>
  );
}

export async function CandidateProfile({ person }: { person: NonNullable<ReturnType<typeof loadPerson>> }) {
  const state = stateConfig();
  const race = person.race;
  const record = personRecord(person);
  const rival = mainRival(race, person.id);
  const news = await newsForPerson(person.id);
  const others = race.people.filter((row) => row.id !== person.id);
  const social = record.profile.social;
  const campaignLinks = social.filter((row) => row.kind === "campaign");
  const officeLinks = social.filter((row) => row.kind === "office");
  const website = record.profile.website;
  const hasLinks = Boolean(website) || social.length > 0;
  const won = isWinner(race.raceId, person.name);
  const surname = lastName(person.name);
  const facts = record.facts.filter((fact) => !/^House vote/.test(fact.term));
  const keyFact = facts.find((fact) => fact.term === "Public service") ?? facts.find((fact) => fact.term === "Career") ?? facts[0] ?? null;
  const moreFacts = facts.filter((fact) => fact !== keyFact);
  const factSources = [
    ...new Map(
      [
        person.filing ? { label: `${state.filings.name} filing`, url: person.filing.url } : null,
        person.writeIn
          ? { label: state.filings.name, url: state.filings.href }
          : {
              label: "Clerk of the U.S. House, nominations",
              url: KY_BALLOT_SOURCES[1].url,
            },
        ...facts.flatMap((fact) => fact.sources),
      ]
        .filter((source): source is { label: string; url: string } => Boolean(source))
        .map((source) => [source.url, source]),
    ).values(),
  ];

  return (
    <div className="wrap [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)]">
      <Crumbs items={[{ href: "/", label: "Home" }, MY_RACES_CRUMB, { href: `/races/${race.raceId}`, label: race.title }, { label: person.name }]} />

      <div className="phead grid grid-cols-[320px_1fr] gap-[48px] mt-[24px] [align-items:start]">
        <div className="pcol">
          <div className={`pph relative rounded-card overflow-hidden [aspect-ratio:4_/_5] [background:linear-gradient(160deg,_var(--navy-600),_var(--navy-800))] ${person.party.key}`}>
            {person.photo ? (
              <img src={person.photo.src} alt={`Portrait of ${person.name}`} width={400} height={500} />
            ) : (
              <div className="ph-empty h-full flex flex-col items-center justify-center gap-[8px] text-(--navy-200)">
                <span className="ini-big" aria-hidden="true">
                  {initials(person.name)}
                </span>
                <span>No photo</span>
              </div>
            )}
          </div>
          {person.photo ? (
            <p className="credit text-(--ink-2) mt-[4px] text-[14px] leading-[1.3] [margin:6px_0_0]">
              Photo: <ExtLink href={person.photo.sourceUrl}>{person.photo.license.startsWith("CC") ? `${person.photo.credit}, ${person.photo.license}` : person.photo.credit}</ExtLink>
            </p>
          ) : null}
        </div>
        <div className="pwho">
          <h1 className="t-h1 [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em]">{person.name}</h1>
          <p className="pline flex flex-wrap items-center [gap:6px_12px] mt-[10px] text-[16px] text-(--ink-2)">
            <PartyTag party={person.party} size="sm" />
            <span>
              <TextLink href={`/races/${race.raceId}`}>{race.runningFor}</TextLink>
              {won ? <WonTag /> : null}
            </span>
            <span>{person.filing ? `Filed to run on ${person.filing.label}` : "Filing not in our records"}</span>
          </p>
          <div className="pact mt-[28px] flex flex-wrap items-center gap-[12px]">
            {rival ? (
              <Button variant="primary" href={`/races/${race.raceId}/compare?a=${person.id}&b=${rival.id}`}>
                Compare with {lastName(rival.name)}
                <Icon name="right" size="sm" />
              </Button>
            ) : null}
            <FollowButton type="candidate" id={person.id} name={person.name} />
            <ReportButton candidateId={person.id} />
          </div>
        </div>
      </div>

      <nav className="jump flex gap-3 flex-wrap mt-[40px] [padding:8px_0] [border-top:1px_solid_var(--line)] [border-bottom:1px_solid_var(--line)] rounded-card pjump" aria-labelledby="jump-l">
        <span className="jump-l" id="jump-l">
          On this page
        </span>
        <TextLink href="#facts">Key facts</TextLink>
        <TextLink href="#own">In their own words</TextLink>
        <TextLink href="#money">Campaign money</TextLink>
        {news.length > 0 ? <TextLink href="#updates">News ({news.length})</TextLink> : null}
      </nav>

      <Section id="facts" headingId="h-vf" title="Key facts">
        {keyFact ? (
          <dl className={factsClasses}>
            <FactRow fact={keyFact} />
          </dl>
        ) : (
          <p className="none text-(--ink-2) italic">No other facts in our records.</p>
        )}
        {moreFacts.length > 0 ? (
          <details className="srcd max-w-[none] more-f">
            <summary>More about {surname}</summary>
            <dl className={factsClasses}>
              {moreFacts.map((fact, index) => (
                <FactRow key={`${fact.term}-${index}`} fact={fact} />
              ))}
            </dl>
          </details>
        ) : null}
        <SourceFooter summary="Sources">
          <ul className="srcl-list [list-style:none] p-[0] [margin:4px_0_0] grid gap-[0]">
            {factSources.map((source) => (
              <li key={source.url}>
                <ExtLink className="xl" href={source.url} icon>
                  {source.label}
                </ExtLink>
              </li>
            ))}
          </ul>
        </SourceFooter>
      </Section>

      <Section id="own" headingId="h-own" title="In their own words" className="sec [margin-top:var(--sec-gap)] claims [background:none] rounded-none p-0">
        <p className="sec-sub text-(--text-muted) text-(--ink-2) mt-[6px] max-w-[64ch]">What {surname} or the campaign has said.</p>
        {record.claims.length === 0 ? <p className="none text-(--ink-2) italic">No sourced statements in our records.</p> : null}
        <div className="own-g grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-[16px] mt-[16px] [align-items:start]">
          {record.claims.map((group, index) => (
            <div className="own [border-top:1px_solid_var(--border)] [border:0] rounded-none p-0 mt-[28px] [background:none] max-w-[none]" key={`${group.source.url}-${index}`}>
              {group.items.map((item, itemIndex) => {
                const [first, rest] = splitSentence(item.text);
                return (
                  <div className="own-i" key={`${item.heading}-${itemIndex}`}>
                    <h3>
                      {item.heading}
                      {item.tag ? (
                        <>
                          {" "}
                          <span className="cs inline-block [font:600_14px/1.4_var(--sans)] text-(--ink-2) [border:1px_solid_var(--line-2)] rounded-ui [padding:0_9px] ml-[8px] [vertical-align:middle]">{item.tag}</span>
                        </>
                      ) : null}
                    </h3>
                    {item.parts ? (
                      <p>
                        {item.parts.map((part, partIndex) => (
                          <span key={partIndex}>
                            {partIndex > 0 ? <br /> : null}
                            {part.text}
                            {part.muted ? (
                              <>
                                {" "}
                                <span className="muted text-(--ink-2)">{part.muted}</span>
                              </>
                            ) : null}
                          </span>
                        ))}
                      </p>
                    ) : rest ? (
                      <p>
                        <More short={first} rest={rest} context={`${surname}'s ${item.heading.toLowerCase()} statement`} />
                      </p>
                    ) : (
                      <p>{item.text}</p>
                    )}
                  </div>
                );
              })}
              <SourceFooter summary="Sources">
                <p className="srcl2 text-[16px] text-(--ink-2) [margin:6px_0_0]">
                  <ExtLink className="xl srcl block text-[16px] text-(--ink-2) mt-[6px]" href={group.source.url} icon>
                    {group.source.label}
                  </ExtLink>
                  {group.source.date ? `, ${dayLabel(group.source.date)}` : null}
                </p>
              </SourceFooter>
            </div>
          ))}
        </div>
        {record.missingIssues.length > 0 ? <p className="none text-(--ink-2) italic">No sourced statement: {record.missingIssues.join(", ")}.</p> : null}
        {hasLinks ? (
          <>
            {website || campaignLinks.length > 0 ? (
              <div className="lgrp mt-[20px]">
                <h3>{website?.kind === "office" && campaignLinks.length === 0 ? "Official office" : "Campaign"}</h3>
                <div className={chipsClasses}>
                  {website ? (
                    <ExtLink className="ui-btn ui-btn--sm ui-chip" href={website.url}>
                      <Icon name="link" size="sm" />
                      Website
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ) : null}
                  {campaignLinks.map((row) => (
                    <ExtLink key={row.url} className="ui-btn ui-btn--sm ui-chip" href={row.url}>
                      {row.platform}
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ))}
                </div>
              </div>
            ) : null}
            {officeLinks.length > 0 ? (
              <div className="lgrp mt-[20px]">
                <h3>Official office</h3>
                <div className={chipsClasses}>
                  {officeLinks.map((row) => (
                    <ExtLink key={row.url} className="ui-btn ui-btn--sm ui-chip" href={row.url}>
                      {row.platform}
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </Section>

      <Section id="money" headingId="h-mo" title="Campaign money">
        <FundingBlock name={person.name} row={person.funding} />
        {person.funding?.status === "ok" ? (
          <p className="whence-b mt-[12px] flex flex-wrap gap-[12px]">
            <Button variant="primary" href={`/finance/candidates/${person.id}`}>
              <Icon name="money" size="sm" />
              See who funds {person.name}
            </Button>
          </p>
        ) : null}
      </Section>

      <div className="discs mt-[32px] grid gap-[8px]">
        {news.length > 0 ? (
          <details className={disclosureClasses} id="updates">
            <summary>
              <span className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">News ({news.length})</span>
            </summary>
            <div className="[padding:0_16px_16px]">
              <ul className={nliteClasses}>
                {news.map((item) => (
                  <li key={item.url}>
                    <ExtLink href={item.url}>{item.title}</ExtLink>
                    <span className={nameClasses}>
                      {item.source} · {dayLabel(item.date)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ) : null}
        {record.profile.votes.length > 0 ? (
          <details className={disclosureClasses} id="record">
            <summary>
              <span className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">Voting record ({record.profile.votes.length})</span>
            </summary>
            <div className="[padding:0_16px_16px]">
              <VoteRecord votes={record.profile.votes} />
            </div>
          </details>
        ) : null}
        {record.profile.endorsements.length > 0 ? (
          <details className={disclosureClasses} id="endorsements">
            <summary>
              <span className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">Endorsements ({record.profile.endorsements.length})</span>
            </summary>
            <div className="[padding:0_16px_16px]">
              <ul className={nliteClasses}>
                {record.profile.endorsements.map((row) => (
                  <li key={`${row.text}-${row.sourceUrl}`}>
                    {row.text}
                    <span className={nameClasses}>
                      <ExtLink href={row.sourceUrl}>{row.sourceName}</ExtLink>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ) : null}
        {others.length > 0 ? (
          <details className={disclosureClasses} id="also">
            <summary>
              <span className="sec-t [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">Also running ({others.length})</span>
            </summary>
            <div className="[padding:0_16px_16px]">
              <ul className="also grid grid-cols-[repeat(auto-fill,_minmax(min(260px,_100%),_1fr))] gap-[12px]">
                {others.map((row) => (
                  <li key={row.id}>
                    <Link href={`/candidates/${row.id}`}>
                      <Face person={row} />
                      <span>
                        <b>{row.name}</b>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ) : null}
      </div>
    </div>
  );
}

const factsClasses = "facts [margin:16px_0_0] [border-top:1px_solid_var(--line)] max-w-[none]";

const chipsClasses = "flex flex-wrap gap-3";

const disclosureClasses = "disc [border:1px_solid_var(--line)] rounded-card [background:var(--band)]";

const nliteClasses = "nlite [list-style:none] m-0 p-0";

const nameClasses = "nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2)";
