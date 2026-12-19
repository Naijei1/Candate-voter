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
        {fact.hint ? <span className="hint block mt-[6px] text-[16px] text-(--ink-2) [&_a]:text-(--ink-2)">{fact.hint}</span> : null}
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
    <div className="wrap [@media(max-width:760px)]:[padding-inline:16px] [margin:0_auto] [max-width:calc(var(--content)_+_2_*_var(--gutter))] [padding-inline:var(--gutter)] [&.page-top]:[padding-top:var(--page-top)] [&.page-top_>_h1:first-child]:mt-0 [&.page-top_>_.crumbs_+_h1]:mt-0">
      <Crumbs items={[{ href: "/", label: "Home" }, MY_RACES_CRUMB, { href: `/races/${race.raceId}`, label: race.title }, { label: person.name }]} />

      <div className="phead grid grid-cols-[320px_1fr] gap-[48px] mt-[24px] [align-items:start] [@media(max-width:1000px)]:grid-cols-[220px_1fr] [@media(max-width:1000px)]:gap-[32px] [@media(max-width:760px)]:grid-cols-[1fr] [@media(max-width:760px)]:gap-[20px] [@media(max-width:760px)]:[body:has(.phead)_&]:grid-cols-[minmax(0,_1fr)] [@media(max-width:760px)]:[body:has(.phead)_&]:gap-[12px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[8px] [@media(max-width:760px)]:[body:has(.phead)_&]:[align-items:start] [@media(max-width:760px)]:[body:has(.phead)_&_.t-h1]:text-[28px] [@media(max-width:760px)]:[body:has(.phead)_&_.t-h1]:m-0 [@media(max-width:760px)]:[body:has(.phead)_&_.lede]:[margin:2px_0_0] [@media(max-width:760px)]:[body:has(.phead)_&_.lede]:text-[16px]">
        <div className="pcol">
          <div className={`pph relative rounded-[12px] overflow-hidden [aspect-ratio:4_/_5] [background:linear-gradient(160deg,_var(--navy-600),_var(--navy-800))] [&_img]:w-full [&_img]:h-full [&_img]:object-cover [&_img]:[object-position:50%_15%] [@media(max-width:760px)]:max-w-[260px] [@media(max-width:760px)]:[body:has(.phead)_&]:max-w-[200px] ${person.party.key}`}>
            {person.photo ? (
              <img src={person.photo.src} alt={`Portrait of ${person.name}`} width={400} height={500} />
            ) : (
              <div className="ph-empty [&_svg]:w-[44%] [&_svg]:[fill:#54606C] [&_.ini-big]:[font:700_48px/1.15_var(--serif)] [&_.ini-big]:text-(--navy-200) [&_.ini-big]:tracking-[.02em] [&_span]:text-[14px] [&_span]:font-semibold [@media(max-width:760px)]:[&_.ini-big]:text-[36px] [&[hidden]]:hidden! h-full flex flex-col items-center justify-center gap-[8px] text-(--navy-200)">
                <span className="ini-big" aria-hidden="true">
                  {initials(person.name)}
                </span>
                <span>No photo</span>
              </div>
            )}
          </div>
          {person.photo ? (
            <p className="credit text-(--ink-2) mt-[4px] [&_a]:text-(--ink-2) text-[14px] leading-[1.3] [margin:6px_0_0] [&_a]:underline [@media(max-width:760px)]:text-[16px]">
              Photo: <ExtLink href={person.photo.sourceUrl}>{person.photo.license.startsWith("CC") ? `${person.photo.credit}, ${person.photo.license}` : person.photo.credit}</ExtLink>
            </p>
          ) : null}
        </div>
        <div className="pwho [&_.role]:text-[18px] [&_.role]:mt-[8px] [@media(max-width:760px)]:[body:has(.phead)_&_.pact]:mt-[8px] [@media(max-width:760px)]:[body:has(.phead)_&]:min-w-0">
          <h1 className="t-h1 [&.pt]:mt-[8px] [@media(max-width:760px)]:text-[36px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:text-[28px] [@media(max-width:760px)]:[body:has(.chead)_&.pt]:pt-[12px] [text-wrap:balance] text-(--text) [font:700_var(--fs-5)/1.15_var(--serif)] tracking-[-.02em]">{person.name}</h1>
          <p className="pline flex flex-wrap items-center [gap:6px_12px] mt-[10px] text-[16px] text-(--ink-2) [&_a]:font-semibold">
            <PartyTag party={person.party} size="sm" />
            <span>
              <Link href={`/races/${race.raceId}`}>{race.runningFor}</Link>
              {won ? <WonTag /> : null}
            </span>
            <span>{person.filing ? `Filed to run on ${person.filing.label}` : "Filing not in our records"}</span>
          </p>
          <div className="pact mt-[28px] [@media(max-width:760px)]:[&_.ui-btn]:[flex:1_1_auto] [@media(max-width:760px)]:[body:has(.phead)_&]:min-w-0 [@media(max-width:760px)]:[body:has(.phead)_&_.ui-btn]:[white-space:normal] [@media(max-width:760px)]:[body:has(.phead)_&_.ui-btn]:w-full [@media(max-width:760px)]:[body:has(.phead)_&_.ui-btn]:text-center flex flex-wrap items-center gap-[12px] [&_.rpt]:min-h-[44px] [&_>_button:last-child]:min-h-[44px]">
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

      <nav className="jump flex [gap:4px_8px] flex-wrap mt-[40px] [padding:8px_0] [border-top:1px_solid_var(--line)] [border-bottom:1px_solid_var(--line)] [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:[padding:0_12px] [&_a]:font-semibold [&_a]:text-[16px] [&_a]:text-(--ink) [&_a]:no-underline [&_a]:rounded-[12px] [&_a:hover]:[background:var(--band)] [@media(max-width:760px)]:[flex-wrap:nowrap] [@media(max-width:760px)]:overflow-x-auto [@media(max-width:760px)]:[scrollbar-width:none] [@media(max-width:760px)]:[margin-inline:-16px] [@media(max-width:760px)]:[padding-inline:16px] [@media(max-width:760px)]:[&_a]:flex-none [@media(max-width:760px)]:[body:has(.chead)_&]:[padding-block:0] [@media(max-width:760px)]:[body:has(.chead)_&_a]:[padding:8px_10px] [@media(max-width:760px)]:[body:has(.chead)_&_a]:min-h-[44px] [@media(max-width:760px)]:[scroll-snap-type:x_proximity] [@media(max-width:760px)]:[scroll-padding-inline:16px] [@media(max-width:760px)]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[&_>_*]:[scroll-snap-align:start] [@media(max-width:760px)]:pr-[40px] rounded-[12px] [@media(max-width:760px)]:[body:has(.phead)_&]:[margin-inline:0] [&_.jump-l]:[flex:0_0_100%] [&_.jump-l]:text-[14px] [&_.jump-l]:font-bold [&_.jump-l]:text-(--ink-2) [&_.jump-l]:[padding:4px_12px_0] [&_.jump-l]:tracking-[.02em] [@media(max-width:700px)]:flex-wrap [@media(max-width:700px)]:[overflow-x:visible] [@media(max-width:700px)]:pr-[16px] [@media(max-width:700px)]:[-webkit-mask-image:none] [@media(max-width:700px)]:[mask-image:none] [@media(max-width:700px)]:[&_a]:[flex:0_1_auto] [:root_&.pjump]:sticky [:root_&.pjump]:[top:var(--hh)] [:root_&.pjump]:z-[6] [:root_&.pjump]:mt-[24px] [:root_&.pjump]:[padding:0_8px] [:root_&.pjump]:[gap:0_4px] [:root_&.pjump]:[flex-wrap:nowrap] [:root_&.pjump]:items-center [:root_&.pjump]:overflow-x-auto [:root_&.pjump]:[scrollbar-width:none] [:root_&.pjump]:[background:var(--surface)] [:root_&.pjump]:[border:0] [:root_&.pjump]:[border-bottom:1px_solid_var(--line)] [:root_&.pjump]:rounded-none [:root_&.pjump]:[box-shadow:0_6px_12px_-10px_rgb(40_46_53_/_30%)] [:root_&.pjump_.jump-l]:flex-none [:root_&.pjump_.jump-l]:[padding:0_8px_0_4px] [:root_&.pjump_a]:flex-none [:root_&.pjump_a]:min-h-[44px] [@media(max-width:760px)]:[:root_&.pjump]:[margin-inline:-16px] [@media(max-width:760px)]:[:root_&.pjump]:[padding-inline:8px_40px] [@media(max-width:760px)]:[:root_&.pjump]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[:root_&.pjump]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:absolute [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:w-[1px] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:h-[1px] [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:overflow-hidden [@media(max-width:760px)]:[:root_&.pjump_.jump-l]:[clip:rect(0_0_0_0)] pjump" aria-labelledby="jump-l">
        <span className="jump-l" id="jump-l">
          On this page
        </span>
        <a href="#facts">Key facts</a>
        <a href="#own">In their own words</a>
        <a href="#money">Campaign money</a>
        {news.length > 0 ? <a href="#updates">News ({news.length})</a> : null}
      </nav>

      <section id="facts" className={sectionClasses} aria-labelledby="h-vf">
        <h2 id="h-vf" className={sectionTitleClasses}>
          Key facts
        </h2>
        {keyFact ? (
          <dl className={factsClasses}>
            <FactRow fact={keyFact} />
          </dl>
        ) : (
          <p className="none text-(--ink-2) italic">No other facts in our records.</p>
        )}
        {moreFacts.length > 0 ? (
          <details className="srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px] [&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none] more-f [&_.facts]:mt-[8px]">
            <summary>More about {surname}</summary>
            <dl className={factsClasses}>
              {moreFacts.map((fact, index) => (
                <FactRow key={`${fact.term}-${index}`} fact={fact} />
              ))}
            </dl>
          </details>
        ) : null}
        <details className={srcdClasses}>
          <summary>Sources</summary>
          <ul className="srcl-list [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center [&_a]:gap-[6px] [list-style:none] p-[0] [margin:4px_0_0] grid gap-[0]">
            {factSources.map((source) => (
              <li key={source.url}>
                <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={source.url} icon>
                  {source.label}
                </ExtLink>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section id="own" className="sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px] [&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px] [@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px] claims [background:none] rounded-none p-0 [&_.sec-t]:[border-left:0] [&_.sec-t]:pl-0 [&_.chips]:mt-[20px] [@media(max-width:760px)]:p-[20px] [body:has(.crumbs,_.page-root)_&_.sec-t]:[border-left:0] [body:has(.crumbs,_.page-root)_&_.sec-t]:pl-0 [@media(max-width:760px)]:[body:has(.phead)_&]:p-[14px] [&_.own-g]:max-w-[none] [&_.own]:max-w-[none] [&_.own-i]:max-w-[none] [&_.own-i_p]:max-w-[none] [&_p]:max-w-[none]" aria-labelledby="h-own">
        <h2 id="h-own" className={sectionTitleClasses}>
          In their own words
        </h2>
        <p className="sec-sub text-(--text-muted) [@media(min-width:761px)]:text-[16px] text-(--ink-2) mt-[6px] max-w-[64ch]">What {surname} or the campaign has said.</p>
        {record.claims.length === 0 ? <p className="none text-(--ink-2) italic">No sourced statements in our records.</p> : null}
        <div className="own-g [&_.own]:m-0 [&_.own:first-of-type]:m-0 [&_.own_+_.own]:m-0 [@media(max-width:760px)]:grid-cols-[minmax(0,_1fr)] [@media(max-width:760px)]:gap-[12px] [&:has(>_.own:only-child)]:grid-cols-[minmax(0,_1fr)] grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-[16px] mt-[16px] [align-items:start]">
          {record.claims.map((group, index) => (
            <div className="own [&_h3]:[font:700_16px/1.3_var(--sans)] [&_p]:mt-[4px] [border-top:1px_solid_var(--border)] [&_.srcl2]:[margin:8px_0_0] [&_.srcl2]:text-[14px] [&_.srcl2]:text-(--ink-2) [@media(max-width:760px)]:[body:has(.phead)_&]:[padding:10px_0] [border:0] rounded-none p-0 mt-[28px] [background:none] [&:first-of-type]:mt-[16px] [&_+_.own]:mt-[28px] [&_.own-i_+_.own-i]:mt-[10px] [body:has(.phead)_&]:[padding:14px_16px] [@media(min-width:761px)]:[&_p]:text-[16px] [@media(max-width:760px)]:[&_.srcl2]:text-[16px] max-w-[none] [&_.chips]:[gap:0_16px] [&_.chip]:min-h-[44px] [&_.chip]:p-0 [&_.chip]:[border:0] [&_.chip]:rounded-none [&_.chip]:[background:none] [&_.chip]:text-(--link) [&_.chip]:font-normal [&_.chip]:underline [&_.chip]:[text-underline-offset:3px] [&_.own-i]:[padding:12px_0] [&_.own-i]:[border-bottom:1px_solid_var(--border)] [&_.srcd]:mt-[4px]" key={`${group.source.url}-${index}`}>
              {group.items.map((item, itemIndex) => {
                const [first, rest] = splitSentence(item.text);
                return (
                  <div className="own-i [&_p]:m-0 [&_+_.own-i]:mt-[12px] [&_p]:max-w-[75ch] [&_dd]:max-w-[75ch]" key={`${item.heading}-${itemIndex}`}>
                    <h3>
                      {item.heading}
                      {item.tag ? (
                        <>
                          {" "}
                          <span className="cs inline-block [font:600_14px/1.4_var(--sans)] text-(--ink-2) [border:1px_solid_var(--line-2)] rounded-[999px] [padding:0_9px] ml-[8px] [vertical-align:middle]">{item.tag}</span>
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
              <details className={srcdClasses}>
                <summary>Sources</summary>
                <p className="srcl2 text-[16px] text-(--ink-2) [margin:6px_0_0] [&_.xl]:[display:inline] [&_.xl]:m-0 [&.top]:[margin:0_0_8px]">
                  <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none srcl block text-[16px] text-(--ink-2) mt-[6px] [@media(max-width:760px)]:text-[16px]" href={group.source.url} icon>
                    {group.source.label}
                  </ExtLink>
                  {group.source.date ? `, ${dayLabel(group.source.date)}` : null}
                </p>
              </details>
            </div>
          ))}
        </div>
        {record.missingIssues.length > 0 ? <p className="none text-(--ink-2) italic">No sourced statement: {record.missingIssues.join(", ")}.</p> : null}
        {hasLinks ? (
          <>
            {website || campaignLinks.length > 0 ? (
              <div className="lgrp mt-[20px] [&_h3]:[font:700_16px/1.3_var(--sans)] [&_h3]:mb-[8px]">
                <h3>{website?.kind === "office" && campaignLinks.length === 0 ? "Official office" : "Campaign"}</h3>
                <div className={chipsClasses}>
                  {website ? (
                    <ExtLink className="ui-chip" href={website.url}>
                      <Icon name="link" size="sm" />
                      Website
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ) : null}
                  {campaignLinks.map((row) => (
                    <ExtLink key={row.url} className="ui-chip" href={row.url}>
                      {row.platform}
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ))}
                </div>
              </div>
            ) : null}
            {officeLinks.length > 0 ? (
              <div className="lgrp mt-[20px] [&_h3]:[font:700_16px/1.3_var(--sans)] [&_h3]:mb-[8px]">
                <h3>Official office</h3>
                <div className={chipsClasses}>
                  {officeLinks.map((row) => (
                    <ExtLink key={row.url} className="ui-chip" href={row.url}>
                      {row.platform}
                      <Icon name="ext" size="xs" />
                    </ExtLink>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      <section id="money" className={sectionClasses} aria-labelledby="h-mo">
        <h2 id="h-mo" className={sectionTitleClasses}>
          Campaign money
        </h2>
        <FundingBlock name={person.name} row={person.funding} />
        {person.funding?.status === "ok" ? (
          <p className="whence-b [&_.ui-btn]:max-w-[100%] [&_.ui-btn]:[white-space:normal] [&_.ui-btn]:text-center [&_.ui-btn]:justify-center [&_.ui-btn]:h-auto [&_.ui-btn]:min-h-[48px] [&_.ui-btn]:[padding-block:8px] [&_a.ui-btn]:max-w-[100%] [&_a.ui-btn]:[white-space:normal] [&_a.ui-btn]:text-center [&_a.ui-btn]:justify-center [&_a.ui-btn]:h-auto [&_a.ui-btn]:min-h-[48px] [&_a.ui-btn]:[padding-block:8px] [@media(max-width:600px)]:[&_.ui-btn]:w-full mt-[12px] flex flex-wrap gap-[12px]">
            <Button variant="primary" href={`/finance/candidates/${person.id}`}>
              <Icon name="money" size="sm" />
              See who funds {person.name}
            </Button>
          </p>
        ) : null}
      </section>

      <div className="discs mt-[32px] grid gap-[8px]">
        {news.length > 0 ? (
          <details className={disclosureClasses} id="updates">
            <summary>
              <span className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">News ({news.length})</span>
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
              <span className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">Voting record ({record.profile.votes.length})</span>
            </summary>
            <div className="[padding:0_16px_16px]">
              <VoteRecord votes={record.profile.votes} />
            </div>
          </details>
        ) : null}
        {record.profile.endorsements.length > 0 ? (
          <details className={disclosureClasses} id="endorsements">
            <summary>
              <span className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">Endorsements ({record.profile.endorsements.length})</span>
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
              <span className="sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0 [body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)] [body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0 [font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em] sm">Also running ({others.length})</span>
            </summary>
            <div className="[padding:0_16px_16px]">
              <ul className="also grid grid-cols-[repeat(auto-fill,_minmax(min(260px,_100%),_1fr))] gap-[12px] [&_a]:flex [&_a]:gap-[12px] [&_a]:items-center [&_a]:[padding:12px_16px] [&_a]:[border:1px_solid_var(--line)] [&_a]:[border-radius:var(--r)] [&_a]:no-underline [&_a]:text-(--ink) [&_a]:min-h-[72px] [&_a:hover]:[background:var(--band)] [&_a_>_span:not(.face)]:flex [&_a_>_span:not(.face)]:flex-col [&_.muted]:text-[16px]">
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

const sectionClasses = [
  "sec [@media(max-width:760px)]:mt-[48px] [margin-top:var(--sec-gap)] [&_.sec-head_+_.sec]:mt-[32px]",
  "[&_.sec_+_.sec]:mt-[56px] [@media(max-width:760px)]:[&_.sec-head_+_.sec]:mt-[24px]",
  "[@media(max-width:760px)]:[&_.sec_+_.sec]:mt-[40px] [@media(max-width:760px)]:[body:has(.phead)_&]:mt-[24px]",
].join(" ");

const sectionTitleClasses = [
  "sec-t [body:has(.crumbs,_.page-root)_&:not(.sm)]:[border-left:0] [body:has(.crumbs,_.page-root)_&:not(.sm)]:pl-0",
  "[body:has(.crumbs,_.page-root)_&]:[border-left-color:var(--red-600)]",
  "[body:has(.crumbs,_.page-root)_&]:[border-left:0] [body:has(.crumbs,_.page-root)_&]:pl-0",
  "[font:700_var(--fs-3)/1.2_var(--serif)] tracking-[-.01em]",
].join(" ");

const factsClasses = [
  "facts [margin:16px_0_0] [border-top:1px_solid_var(--line)] [&_>_div]:grid [&_>_div]:grid-cols-[170px_1fr]",
  "[&_>_div]:gap-[16px] [&_>_div]:[padding:14px_0] [&_>_div]:[border-bottom:1px_solid_var(--line)]",
  "[&_dt]:text-[14px] [&_dt]:font-semibold [&_dt]:text-(--text-muted) [&_dd]:m-0 [&_dd]:text-[16px]",
  "[@media(max-width:760px)]:[&_>_div]:grid-cols-[1fr] [@media(max-width:760px)]:[&_>_div]:gap-[2px]",
  "[&_>_div]:rounded-none [&_dd]:text-(--text) [&_dd]:font-semibold [&_dd_.none]:font-normal",
  "[&_dd_.muted]:font-normal [@media(max-width:760px)]:[body:has(.phead)_&_>_div]:[padding:8px_0]",
  "[#facts_&]:max-w-[none] [@media(min-width:761px)]:[&_dd]:text-[16px] [@media(max-width:760px)]:[&_dt]:text-[16px]",
  "max-w-[none] [dl&]:max-w-[none]",
].join(" ");

const srcdClasses = [
  "srcd [&_>_summary]:cursor-pointer [&_>_summary]:inline-flex [&_>_summary]:items-center [&_>_summary]:min-h-[44px]",
  "[&_>_summary]:font-semibold [&_>_summary]:text-(--link) [&[open]_>_summary]:mb-[4px] max-w-[none]",
].join(" ");

const chipsClasses = [
  "chips flex flex-wrap gap-[8px] [&.col]:flex-col [&.col]:items-stretch",
  "[@media(max-width:600px)]:[&_.chip]:pt-[8px] [@media(max-width:600px)]:[&_.chip]:pb-[8px]",
  "[&.col_.chip]:rounded-[12px] [&.col_.chip]:[padding:10px_14px] [&.col_.chip]:min-h-[44px] [&[role='group']]:flex",
  "[&[role='group']]:flex-wrap [&[role='group']]:[gap:0_24px]",
  "[&[role='group']]:[border-bottom:1px_solid_var(--border)] [&[role='group']]:mb-[16px] [&_>_a.chip]:min-h-[44px]",
  "[&_>_a.chip]:p-0 [&_>_a.chip]:[border:0] [&_>_a.chip]:rounded-none [&_>_a.chip]:[background:none]",
  "[&_>_a.chip]:text-(--link) [&_>_a.chip]:font-normal [&_>_a.chip]:underline",
  "[&_>_a.chip]:[text-underline-offset:3px] [&_>_a.chip:hover]:text-(--text) [&_>_a.chip:hover]:[background:none]",
].join(" ");

const disclosureClasses = [
  "disc [border:1px_solid_var(--line)] rounded-[12px] [background:var(--band)] [&_>_summary]:cursor-pointer",
  "[&_>_summary]:[list-style:none] [&_>_summary]:flex [&_>_summary]:items-center [&_>_summary]:justify-between",
  "[&_>_summary]:min-h-[48px] [&_>_summary]:[padding:0_16px] [&_.sec-t]:m-0 [&_.sec-t]:[border:0]! [&_.sec-t]:p-0!",
  "[&_.sec-t]:text-[18px] [details&]:[background:none] [details&]:[border:0]",
  "[details&]:[border-top:1px_solid_var(--border)] [details&]:rounded-none",
  "[details&:last-of-type]:[border-bottom:1px_solid_var(--border)] [details&_>_summary]:[padding-inline:0]",
].join(" ");

const nliteClasses = [
  "nlite [list-style:none] m-0 p-0 [&_li]:[padding:10px_0] [&_li]:[border-top:1px_solid_var(--line)]",
  "[&_li:first-child]:[border-top:0] [&_a]:block [&_a]:font-semibold [&_.nm]:block [&_.nm]:text-[14px]",
  "[&_.nm]:text-(--ink-2) [&_.nm]:mt-[2px]",
].join(" ");

const nameClasses = [
  "nm flex flex-wrap [gap:4px_16px] text-[16px] text-(--ink-2) [&_>_span:first-child]:font-semibold",
  "[&_>_span:first-child]:text-(--text-muted) [@media(min-width:761px)]:text-[14px]",
  "[@media(max-width:760px)]:text-[16px]",
].join(" ");
