import { Section } from "@/components/page/Section";
import { PageShell } from "@/components/page/PageShell";
import { SourceFooter } from "@/components/page/SourceFooter";
import Link from "next/link";
import { ReportButton } from "@/components/tv/client/Report";
import { CommitteeRoles, CommitteeSourceLine, IncomingElsewhere, IncomingList, SocialLinks, SocialSourceLine } from "@/components/tv/Congress";
import { PartyTag, WonTag } from "@/components/ui/Guide";
import { ExtLink } from "@/components/tv/ExtLink";
import { Icon } from "@/components/ui/Icon";
import { StatePick } from "@/components/tv/StatePick";
import { incomingFor } from "@/lib/congress/incoming";
import { memberByBioguide } from "@/lib/congress/officeholders";
import { dayLabel } from "@/lib/format";
import { currentKentuckyOfficeholders, KY_CONGRESSIONAL_ROSTER_SOURCE } from "@/lib/site/ky-officeholders";
import { kyStatewide, type StatewideOfficial } from "@/lib/site/ky-statewide";
import { portraitFor } from "@/lib/site/stances";
import { stateConfig, statePath } from "@/lib/states";
import { initials, partyInfo } from "@/lib/tv/party";
import { allRaces } from "@/lib/tv/people";
import { RESULTS_SOURCE, RESULTS_VISIBLE, winnerName } from "@/lib/tv/results-gate";

type Row = { key: string; bioguide: string; name: string; url: string; party: string; line: string; photo: string | null; race?: { href: string; title: string } | null };

function Person({ row }: { row: Row }) {
  return (
    <li className="orow grid gap-[20px] [padding:18px_0] [border:0] rounded-none [background:none] grid-cols-[64px_minmax(0,_1fr)] [border-bottom:1px_solid_var(--border)] [box-shadow:none] max-w-[none] [&_.ob]:grid [&_.ob]:grid-cols-[minmax(0,_4fr)_minmax(0,_3fr)_minmax(0,_4fr)] [&_.ob]:[column-gap:32px] [&_.ob]:[row-gap:4px] [&_.ob]:[align-items:start] [&_.ob_>_b]:[grid-column:1] [&_.ob_>_.ptag]:[grid-column:1] [&_.ob_>_p:not(.ol)]:[grid-column:1] [&_.ob_>_.ptag]:[justify-self:start] [&_.ob_>_.ol]:[grid-column:2] [&_.ob_>_.ol]:[grid-row:1_/_span_2] [&_.ob_>_.ol]:m-0 [&_.ob_>_.soc]:[grid-column:3] [&_.ob_>_.soc]:[grid-row:1_/_span_3] [&_.ob_>_.soc]:m-0 [&_.ob_>_.cm]:[grid-column:1_/_-1] [@media(max-width:760px)]:[&_.ob]:grid-cols-[1fr] [@media(max-width:760px)]:[&_.ob_>_*]:[grid-column:1]! [@media(max-width:760px)]:[&_.ob_>_*]:[grid-row:auto]!">
      <span className={`oph w-[64px] h-[80px] rounded-[12px] overflow-hidden flex-none [background:var(--map-1)] grid [place-items:center] [&_img]:w-full [&_img]:h-full [&_img]:object-cover [&_img]:[object-position:50%_20%] [&_.ini]:font-bold [&_.ini]:text-(--text)${row.photo ? "" : " noimg"}`}>{row.photo ? <img src={row.photo} alt="" width={64} height={80} loading="lazy" /> : <span className="ini">{initials(row.name)}</span>}</span>
      <div className="ob flex flex-col gap-[4px] items-start min-w-0 [&_b]:text-[18px] [&_p]:text-[16px] [&_p]:text-(--ink-2) [&_b]:[overflow-wrap:anywhere] [&_.soc]:[align-self:stretch] [&_.cm]:[align-self:stretch]">
        <b>
          <ExtLink href={row.url} icon>
            {row.name}
          </ExtLink>
        </b>
        <PartyTag party={partyInfo(row.party)} size="sm" />
        <p>{row.line}</p>
        {row.race ? (
          <p className="ol flex flex-wrap [gap:8px_12px] items-center [&_a:first-child]:min-h-[32px] [&_a:first-child]:inline-flex [&_a:first-child]:items-center [@media(pointer:coarse)]:[&_a:first-child]:min-h-[44px] [@media(pointer:coarse)]:[&_a:first-child]:inline-flex [@media(pointer:coarse)]:[&_a:first-child]:items-center [&_.rtag]:[border:0] [&_.rtag]:rounded-none [&_.rtag]:p-0 [&_.rtag]:[background:none] [&_.rtag]:text-(--link) [&_.rtag]:underline [&_.rtag]:min-h-[44px] [&_.rtag]:inline-flex [&_.rtag]:items-center">
            <Link className="rtag inline-flex items-center min-h-[28px] [padding:0_10px] rounded-[999px] [border:1px_solid_var(--line-2)] text-[14px] text-(--ink) no-underline ml-0 [&:hover]:[background:var(--band)] [@media(pointer:coarse)]:min-h-[44px] [@media(pointer:coarse)]:inline-flex [@media(pointer:coarse)]:items-center [@media(pointer:coarse)]:[padding:0_14px]" href={row.race.href}>
              {row.race.title}
            </Link>
          </p>
        ) : null}
        <SocialLinks name={row.name} social={memberByBioguide(row.bioguide)?.social} />
        <CommitteeRoles bioguide={row.bioguide} name={row.name} />
      </div>
    </li>
  );
}

function statewideRow(person: StatewideOfficial): Row {
  return { key: person.id, bioguide: person.id, name: person.name, url: person.officialSite, party: person.party, line: `${person.office}. ${person.term}`, photo: person.photo?.src ?? null };
}

export default function OfficeholdersPage() {
  const state = stateConfig();
  const races = allRaces(state);
  const raceFor = (fecIds: readonly string[]) => {
    const race = races.find((item) => item.people.some((person) => fecIds.includes(person.id)));
    return race ? { href: `/races/${race.raceId}`, title: race.title } : null;
  };
  const members = currentKentuckyOfficeholders();
  const { senators, officers } = kyStatewide();
  const senateRows: Row[] = senators.map(statewideRow);
  const houseRows: Row[] = members
    .filter((member) => member.office === "house")
    .sort((a, b) => (a.district ?? 0) - (b.district ?? 0))
    .map((member) => ({
      key: member.bioguide,
      bioguide: member.bioguide,
      name: member.name,
      url: member.url,
      party: member.party,
      line: `District ${member.district}. Term ends ${dayLabel(member.termEnd)}.`,
      photo: member.fecIds.map((id) => portraitFor(id)?.src).find(Boolean) ?? null,
      race: raceFor(member.fecIds),
    }));
  const incoming = RESULTS_VISIBLE ? races.flatMap((race) => (winnerName(race.raceId) ? [{ race, name: winnerName(race.raceId) as string }] : [])) : [];
  return (
    <>
      <PageShell nested
      crumbs={[{ href: "/", label: "Home" }, { label: "Officeholders" }]}
      title="Officeholders"
    >
        <p className="lede text-[18px] text-(--text-muted) mt-[12px] max-w-[62ch] [@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[body:has(.chead)_&]:text-[16px] [@media(max-width:760px)]:[body:has(.chead)_&]:[margin-block:4px_8px] [@media(min-width:761px)]:text-[18px] [&.sm]:text-[16px] [&.sm]:mt-0 [&.sm]:mb-[16px]">
          Who holds office now. <Link href={statePath(state)}>Who is running</Link>
        </p>
        <Section
          grouped
          headingId="o-s"
          title="U.S. Senate"
        >
          <ul className={olistClasses}>
            {senateRows.map((row) => (
              <Person key={row.key} row={row} />
            ))}
          </ul>
        </Section>
        <Section
          grouped
          headingId="o-h"
          title="U.S. House"
        >
          <ul className={olistClasses}>
            {houseRows.map((row) => (
              <Person key={row.key} row={row} />
            ))}
          </ul>
          <SourceFooter>
            Source:{" "}
            <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={KY_CONGRESSIONAL_ROSTER_SOURCE} icon>
              Congress legislators, current members
            </ExtLink>
          </SourceFooter>
          <SocialSourceLine />
          <CommitteeSourceLine />
        </Section>
        {incoming.length ? (
          <Section
            grouped
            headingId="o-i"
            title={<>Elected in {state.cycle}</>}
          >
            <ul className="rlist flex flex-col [border:0] rounded-none [background:none] overflow-hidden [&_>_*_+_*]:[border-top:1px_solid_var(--line)] [&_[hidden]]:hidden [&_.rrow.sr-row]:grid-cols-[48px_1fr_24px] [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border:0] [body:has(.crumbs,_.page-root)_&]:[border-top:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:[border-bottom:1px_solid_var(--border)] [body:has(.crumbs,_.page-root)_&]:rounded-none [body:has(.crumbs,_.page-root)_&]:[background:none] [&_.rrow]:[padding-inline:0]">
              {incoming.map(({ race, name }) => (
                <li key={race.raceId}>
                  <Link className="rrow grid grid-cols-[48px_1fr_auto_auto_24px] gap-[16px] items-center [padding:14px_20px] no-underline text-(--ink) min-h-[72px] [&:hover]:[background:var(--band)] [&_.num]:w-[44px] [&_.num]:h-[44px] [&_.num]:rounded-[50%] [&_.num]:grid [&_.num]:[place-items:center] [&_.num]:[background:var(--surface-2)] [&_.num]:text-(--text) [&_.num]:[font:700_18px/1.15_var(--serif)] [&_.rt]:flex [&_.rt]:flex-col [&_.rt]:min-w-0 [&_.rt_b]:text-[18px] [&_.rt_span]:text-[16px] [&_.rt_span]:text-(--ink-2) [&_.end]:text-(--ink-2) [&_.rt_b]:[overflow-wrap:anywhere] [@media(max-width:760px)]:grid-cols-[44px_1fr_24px] [@media(max-width:760px)]:[padding:12px_16px] [@media(max-width:760px)]:[&_.faces]:hidden [@media(max-width:760px)]:[&_.yours-tag]:hidden [@media(max-width:760px)]:[&_.rr-gap]:hidden sr-row" href={`/races/${race.raceId}`}>
                    <span className="ai w-[40px] h-[40px] rounded-[12px] grid [place-items:center] [background:var(--band)] text-(--text)">
                      <Icon name="ballot" size="sm" />
                    </span>
                    <span className="rt">
                      <b>
                        {name} <WonTag />
                      </b>
                      <span>{race.title}</span>
                    </span>
                    <Icon name="right" size="sm" />
                  </Link>
                </li>
              ))}
            </ul>
            <SourceFooter>
              Source:{" "}
              <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={RESULTS_SOURCE.url} icon>
                {RESULTS_SOURCE.label}
              </ExtLink>
            </SourceFooter>
          </Section>
        ) : null}
        <IncomingList delegation={incomingFor(state.code)} stateName={state.name} headingId="o-inc" />
        <IncomingElsewhere />
        <Section
          grouped
          headingId="o-w"
          title="Statewide offices"
        >
          <ul className={olistClasses}>
            {officers.map((person) => (
              <Person key={person.id} row={statewideRow(person)} />
            ))}
          </ul>
          <SourceFooter>
            Source:{" "}
            {[...new Map(officers.flatMap((person) => person.sources).map((source) => [source.url, source])).values()].map((source, index) => (
              <span key={source.url}>
                {index ? "; " : ""}
                <ExtLink className="xl [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.xs]:ml-[4px] [&_.ic.xs]:[vertical-align:-2px] [&_.ic.xs]:flex-none" href={source.url} icon>
                  {source.name}
                </ExtLink>
              </span>
            ))}
          </SourceFooter>
        </Section>
        <Section
          grouped
          headingId="h-us"
          title="Members of Congress in every state"
          sub="Each state’s current U.S. Senators and Representatives."
        >
          <StatePick to="delegation" label="State" />
        </Section>
        <p className="page-f [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center flex flex-wrap [gap:8px_24px] items-center mt-[48px] pt-[24px] [border-top:1px_solid_var(--line)]">
          <ReportButton>
            <Icon name="flag" size="sm" />
            Report an error
          </ReportButton>
        </p>
      </PageShell>
    </>
  );
}

const olistClasses = [
  "olist grid-cols-[repeat(auto-fill,_minmax(min(340px,_100%),_1fr))] gap-[16px]",
  "[@media(max-width:760px)]:grid-cols-[1fr] block [border-top:1px_solid_var(--border)]",
].join(" ");
